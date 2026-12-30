"""The door service. Every request carries a key, and the key says what it may do."""

import asyncio
import contextlib
import logging
import platform
import subprocess
import time
from collections import Counter
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path
from typing import cast

import httpx
from starlette.applications import Starlette
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import FileResponse, HTMLResponse, JSONResponse, Response
from starlette.routing import BaseRoute, Mount, Route
from starlette.staticfiles import StaticFiles

from .building import Building, DoorStayedShut, LoginRefused, NoAnswer, PortalError
from .calls import KEPT, RATE, Calls, Film
from .faces import Faces, NoFace
from .home import Home
from .keys import Key, Keys
from .push import NotSent, Phone, PhoneGone, Push
from .scene import Scene, guess, look_outside
from .siri import CAN_SIGN, make_shortcut

ROOT = Path(__file__).parent.parent
WEB = ROOT / "web" / "dist"
WAY = "way"  # the painting of the way up. Like the words, only for a key that shows it
PAGE_RULES = {
    "Content-Security-Policy": "default-src 'self'; img-src 'self' blob: data:; "
    "media-src blob:; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-cache",
}
BIGGEST_PHOTO = 5_000_000
SURE = 2  # pictures in one call that must look like someone, before we say the name
CERTAIN = 3  # and that must be certain, before their face opens the door
TRIES = 3  # to open it in one call, if the portal says no
RINGING = 60  # seconds a phone that was off may still be told that someone rang
DAY = 24 * 3600
log = logging.getLogger("door")


@dataclass
class Call:
    since: int
    film: Film
    picture: bytes | None = None
    face_seen: bool = False
    looked_like: Counter[str] = field(default_factory=Counter[str])  # in how many pictures
    certain: Counter[str] = field(default_factory=Counter[str])
    let_in: str | None = None  # whose face opened the door
    tries: int = 0
    told: str = ""  # the last thing our phones heard about it

    @property
    def names(self) -> list[str]:
        return sorted(name for name, times in self.looked_like.items() if times >= SURE)


class Door:
    def __init__(
        self,
        home: Home,
        portal: Building,
        keys: Keys,
        faces: Faces,
        calls: Calls,
        push: Push,
        every: float = 5,
        weather: Callable[[], Awaitable[Scene]] | None = None,
    ) -> None:
        self.home = home
        self.portal = portal
        self.keys = keys
        self.faces = faces
        self.calls = calls
        self.push = push
        self._sending: set[asyncio.Task[None]] = set()
        self.every = every
        self.weather = weather or (lambda: look_outside(home.town.latitude, home.town.longitude))
        self.call: Call | None = None
        self.scene: Scene = guess(datetime.now())
        self.since = int(time.time())
        self.machine = _machine()

    async def watch_the_weather(self) -> None:
        while True:
            try:
                self.scene = await self.weather()
            except (httpx.HTTPError, LookupError, TypeError, ValueError) as error:
                log.warning("no weather: %r", error)
                self.scene = guess(datetime.now())
            await asyncio.sleep(600)

    async def watch_for_calls(self) -> None:
        trouble = 0
        while True:
            try:
                await self._look()
                trouble = 0
            except LoginRefused:
                log.error("the portal refused the login, not trying again until a restart")
                return
            except Exception as error:  # whatever it is: a door that stops listening is worse
                trouble += 1
                log.warning("%s", error, exc_info=not isinstance(error, PortalError))
                with contextlib.suppress(Exception):
                    await self.end_call()
            await asyncio.sleep(0 if self.call else min(self.every * 2**trouble, 300))

    async def _look(self) -> None:
        if not await self.portal.is_someone_calling():
            await self.end_call()
            return
        if self.call is None:
            since = int(time.time())
            self.calls.started(since)
            self.call = Call(since, Film(self.calls.film(since)))
            log.info("someone is calling")
        await self._film(self.call)
        self._tell_about(self.call)

    def _tell_about(self, call: Call) -> None:
        """When they ring, a second in so there may be a name, and when they are let in."""
        if call.let_in:
            news, lasts = f"{call.let_in} was let in", DAY
        elif not call.told:
            names = " and ".join(call.names) or "Someone"
            news, lasts = f"{names} {'are' if len(call.names) > 1 else 'is'} at the door", RINGING
        else:
            return
        if news != call.told:
            call.told = news
            self.tell(news, tag=f"call-{call.since}", lasts=lasts)

    def tell(self, news: str, but: Key | None = None, tag: str = "", lasts: int = DAY) -> None:
        """Every phone that asked for it, except the ones with the key that did it."""
        for key_id, phone in self.keys.phones():
            if but is None or key_id != but.id:
                self.send(phone, news, tag=tag, lasts=lasts)

    def send(self, phone: Phone, title: str, body: str = "", tag: str = "", lasts: int = DAY) -> None:
        """On its own, so the door never waits for Apple or Google."""

        async def sending() -> None:
            try:
                await self.push.send(phone, title, body, tag, lasts)
            except PhoneGone:
                self.keys.forget_phone(phone.endpoint)
            except NotSent as error:
                log.warning("a phone was not told: %s", error)

        task = asyncio.create_task(sending())
        self._sending.add(task)
        task.add_done_callback(self._sending.discard)

    async def _film(self, call: Call) -> None:
        """One second of pictures, each on the film and through the face matching."""
        for _ in range(RATE):
            until = time.monotonic() + 1 / RATE
            try:
                picture = await self.portal.picture()
            except PortalError as error:
                log.warning("no picture: %s", error)
                picture = None
            if picture is None:
                await asyncio.sleep(1)
                return
            if call.picture is None:
                log.info("the camera is on, %d bytes", len(picture))
                self.calls.picture(call.since).write_bytes(picture)
            call.picture = picture
            await asyncio.to_thread(call.film.add, picture, time.time())
            await self._recognise(call, picture)
            await self._let_in(call)
            await asyncio.sleep(max(0, until - time.monotonic()))

    async def _recognise(self, call: Call, picture: bytes) -> None:
        faces = await asyncio.to_thread(self.faces.who, picture)
        if faces and not call.face_seen:
            call.face_seen = True
            self.calls.picture(call.since).write_bytes(picture)  # the history shows the first one with a face
        before = call.names
        call.looked_like.update({face.name for face in faces if face})
        call.certain.update({face.name for face in faces if face and face.certain})
        for name in call.names:
            if name not in before:
                log.info("it looks like %s", name)

    async def _let_in(self, call: Call) -> None:
        """Opens the door, once a call, for someone whose face may."""
        if call.let_in or call.tries == TRIES:
            return
        welcome = [
            name for name, times in call.certain.items() if times >= CERTAIN and self.faces.opens(name)
        ]
        if not welcome:
            return
        call.tries += 1
        try:
            await self.portal.open_street_door()
        except LoginRefused:
            raise
        except PortalError as error:
            log.warning("could not open for the face of %s: %s", welcome[0], error)
            return
        call.let_in = welcome[0]
        log.info("the face of %s opened the street door", welcome[0])

    async def end_call(self) -> None:
        if self.call is None:
            return
        call = self.call
        try:
            await asyncio.to_thread(call.film.end, time.time())  # the door can be opened meanwhile
            self.calls.ended(call.since, int(time.time()), call.names, call.let_in is not None)
        finally:
            self.call = None  # last, because the page then looks for it in the history


def _machine() -> str:
    """What this runs on, like "Apple M1 Pro" or "Raspberry Pi 5 Model B Rev 1.0"."""
    if platform.system() == "Darwin":
        command = ["/usr/sbin/sysctl", "-n", "machdep.cpu.brand_string"]
        return subprocess.run(command, capture_output=True, text=True).stdout.strip()  # noqa: S603
    board = Path("/proc/device-tree/model")
    return board.read_text().strip("\0\n") if board.exists() else f"{platform.system()} {platform.machine()}"


type Handler = Callable[[Request, Door, Key], Awaitable[Response]]


def _with_key(handler: Handler, home: bool, forever: bool) -> Callable[[Request], Awaitable[Response]]:
    async def checked(request: Request) -> Response:
        door = cast(Door, request.app.state.door)
        secret = request.headers.get("x-door-key", "")
        key = door.keys.find(secret) if secret else None
        if key is None:
            return JSONResponse(
                {"said": "This key doesn't work.", "key": "unknown" if secret else "none"}, 401
            )
        if key.ended:
            ended = {"key": "ended", "name": key.name, "ended": key.ends}
            return JSONResponse({"said": "This key has ended.", **ended}, 401)
        if home and not key.home:
            raise HTTPException(403, "This key only opens the door.")
        if forever and key.ends is not None:
            raise HTTPException(403, "Only for a key that never ends.")
        answer = await handler(request, door, key)
        answer.headers.setdefault("Cache-Control", "no-store")
        return answer

    return checked


async def me(_: Request, door: Door, key: Key) -> Response:
    home = door.home
    return JSONResponse(
        {
            **asdict(key),
            "address": home.address,
            "link": home.link,
            "has_way": home.way is not None,
            "way_up": home.way.model_dump(exclude={"looks"}) if home.way and key.way else None,
            "siri": key.ends is None and CAN_SIGN,
            "push_key": door.push.public_key,
        }
    )


async def about(_: Request, door: Door, _key: Key) -> Response:
    """How the door is doing. The numbers are for as long as calls are kept."""
    rang = door.calls.all()
    opened = door.keys.uses_since(int(time.time()) - KEPT) + sum(call.let_in for call in rang)
    speed = door.faces.speed()
    return JSONResponse(
        {
            "opened": opened,
            "rang": len(rang),
            "face_ms": speed and round(speed * 1000),
            "since": door.since,
            "machine": door.machine,
        }
    )


async def scene(_: Request, door: Door, _key: Key) -> Response:
    now = door.scene
    day, night = (door.home.painting(name) for name in (now.painting, f"{now.painting.split('-')[0]}-night"))
    return JSONResponse({**asdict(now), "painting": day, "night": night})


async def painting(request: Request, door: Door, key: Key) -> Response:
    name, folder = request.path_params["name"], door.home.paintings
    if name == WAY and not key.way:
        raise HTTPException(404, "No such painting.")
    return _picture(request, folder, name)


def _picture(request: Request, folder: Path, name: str) -> Response:
    if name not in {file.stem for file in folder.glob("*.webp")}:  # a Mac also finds Way when asked for way
        raise HTTPException(404, "No such painting.")
    file = folder / f"{name}.webp"
    picture = FileResponse(file, headers={"Cache-Control": "private, no-cache"}, stat_result=file.stat())
    if request.headers.get("if-none-match") == picture.headers["etag"]:
        return Response(status_code=304, headers=dict(picture.headers))
    return picture


def _why_not(error: PortalError) -> str:
    match error:
        case DoorStayedShut():
            return "Didn't open. Try again."
        case NoAnswer():
            return "No answer. Try the door."
        case LoginRefused():
            return "The portal locked us out."
        case _:
            return "The portal is down."


async def open_door(_: Request, door: Door, key: Key) -> Response:
    try:
        await door.portal.open_street_door()
    except PortalError as error:
        log.warning("%s could not open: %s", key.name, error)
        raise HTTPException(502, _why_not(error)) from error
    door.keys.used(key)
    log.info("%s opened the street door", key.name)
    door.tell(f"{key.name} opened the door", but=key)
    return JSONResponse({"said": "The door is open."})


async def siri(_: Request, door: Door, key: Key) -> Response:
    """A shortcut with this key in it. Siri asks from anywhere, so it needs the public address."""
    if door.home.link is None:
        raise HTTPException(409, "No public address yet")
    try:
        shortcut = await asyncio.to_thread(make_shortcut, door.home.link, key.secret)
    except subprocess.CalledProcessError as error:
        log.warning("could not sign the shortcut: %s", error.stderr)
        raise HTTPException(502, "Couldn't make it") from error
    return Response(shortcut, media_type="application/octet-stream")


async def call(_: Request, door: Door, _key: Key) -> Response:
    now = door.call
    if now is None:
        return JSONResponse({"calling": False})
    return JSONResponse(
        {
            "calling": True,
            "names": now.names,
            "picture": now.picture is not None,
            "let_in": now.let_in is not None,
        }
    )


async def camera(_: Request, door: Door, _key: Key) -> Response:
    if door.call is None or door.call.picture is None:
        raise HTTPException(404, "No picture right now.")
    return Response(door.call.picture, media_type="image/jpeg")


async def list_calls(_: Request, door: Door, _key: Key) -> Response:
    return JSONResponse([asdict(call) for call in door.calls.all()])


async def call_picture(request: Request, door: Door, _key: Key) -> Response:
    return _private_file(door.calls.picture(int(request.path_params["since"])))


async def call_film(request: Request, door: Door, _key: Key) -> Response:
    return _private_file(door.calls.film(int(request.path_params["since"])))


async def forget_call(request: Request, door: Door, _key: Key) -> Response:
    door.calls.forget(int(request.path_params["since"]))
    return Response(status_code=204)


def _private_file(file: Path) -> Response:
    if not file.is_file():
        raise HTTPException(404, "Not here any more.")
    return FileResponse(file)


async def list_keys(_: Request, door: Door, key: Key) -> Response:
    return JSONResponse([asdict(one) for one in door.keys.all() if not one.outlasts(key)])


def _theirs(request: Request, door: Door, key: Key) -> int:
    """The key they want to change. With one that ends, only those that end no later."""
    wanted = int(request.path_params["key_id"])
    if any(one.id == wanted and one.outlasts(key) for one in door.keys.all()):
        raise HTTPException(403, "That key lasts longer than yours.")
    return wanted


async def lend_key(request: Request, door: Door, key: Key) -> Response:
    match await body(request):
        case {"name": str(name), "ends": int() | None as ends, "home": bool(home), "way": bool(way)}:
            name = name.strip()
        case _:
            raise HTTPException(422, "A key needs a name and an end.")
    if not 0 < len(name) <= 40:
        raise HTTPException(422, "A key needs a name.")
    if ends is not None and ends <= time.time():
        raise HTTPException(422, "That time has already passed.")
    if key.ends is not None and (ends is None or ends > key.ends):
        raise HTTPException(422, "Your own key ends before that.")
    return JSONResponse(asdict(door.keys.lend(name, ends, home, way)), 201)


async def show_way(request: Request, door: Door, key: Key) -> Response:
    match await body(request):
        case {"way": bool(way)}:
            door.keys.show_way(_theirs(request, door, key), way)
        case _:
            raise HTTPException(422, "Show the way or not?")
    return Response(status_code=204)


async def take_back_key(request: Request, door: Door, key: Key) -> Response:
    key_id = _theirs(request, door, key)
    if key_id == key.id:
        raise HTTPException(409, "You're using this key right now.")
    door.keys.take_back(key_id)
    return Response(status_code=204)


async def list_faces(_: Request, door: Door, _key: Key) -> Response:
    faces = door.faces
    return JSONResponse(
        [
            {"name": name, "photos": len(faces.photos(name)), "opens": faces.opens(name)}
            for name in faces.names()
        ]
    )


async def let_face_open(request: Request, door: Door, _key: Key) -> Response:
    match await body(request):
        case {"opens": bool(opens)}:
            door.faces.let_open(request.path_params["name"], opens)
        case _:
            raise HTTPException(422, "Open the door or not?")
    return Response(status_code=204)


async def add_face(request: Request, door: Door, _key: Key) -> Response:
    if int(request.headers.get("content-length", BIGGEST_PHOTO + 1)) > BIGGEST_PHOTO:
        raise HTTPException(413, "That photo is too big.")
    try:
        await asyncio.to_thread(door.faces.add, request.path_params["name"].strip(), await request.body())
    except NoFace as error:
        raise HTTPException(422, "I can't see a face in that photo.") from error
    except ValueError as error:
        raise HTTPException(422, f"For the name, {error}.") from error
    return Response(status_code=201)


def _photo(request: Request, door: Door) -> tuple[Path, int]:
    """The one it asks for, and how many they have."""
    photos = door.faces.photos(request.path_params["name"])
    if int(request.path_params["photo"]) >= len(photos):
        raise HTTPException(404, "No such photo.")
    return photos[int(request.path_params["photo"])], len(photos)


async def face_photo(request: Request, door: Door, _key: Key) -> Response:
    return _private_file(_photo(request, door)[0])


async def remove_photo(request: Request, door: Door, _key: Key) -> Response:
    photo, all_of_them = _photo(request, door)
    if all_of_them == 1:
        raise HTTPException(409, "That's the only photo of them.")
    await asyncio.to_thread(door.faces.remove, request.path_params["name"], photo)
    return Response(status_code=204)


async def forget_face(request: Request, door: Door, _key: Key) -> Response:
    door.faces.forget(request.path_params["name"])
    return Response(status_code=204)


async def add_phone(request: Request, door: Door, key: Key) -> Response:
    match await body(request):
        case {"endpoint": str(endpoint), "keys": {"p256dh": str(p256dh), "auth": str(auth)}} if (
            endpoint.startswith("https://")
        ):
            if door.keys.add_phone(key, endpoint, p256dh, auth):
                door.send(Phone(endpoint, p256dh, auth, key.secret), "Notifications are on")
        case _:
            raise HTTPException(422, "That is not a phone.")
    return Response(status_code=204)


async def forget_phone(request: Request, door: Door, _key: Key) -> Response:
    match await body(request):
        case {"endpoint": str(endpoint)}:
            door.keys.forget_phone(endpoint)
        case _:
            raise HTTPException(422, "Which phone?")
    return Response(status_code=204)


def pages(home: Home) -> list[BaseRoute]:
    """What anyone gets, also without a key: the page with nothing in it yet, and the street in characters."""

    async def page(_: Request) -> Response:
        """With what it has to know before it can draw anything: where the door and the windows are."""
        where = home.street.model_dump_json(exclude={"looks": True, "hall": True, "tree": {"looks"}})
        return HTMLResponse((WEB / "index.html").read_text().replace("{}", where, 1), headers=PAGE_RULES)

    async def characters(request: Request) -> Response:
        return _picture(request, home.paintings, "characters")

    def file(name: str) -> Route:
        async def send(_: Request) -> Response:
            return FileResponse(WEB / name, headers={"Cache-Control": "no-cache"})

        return Route(f"/{name}", send)

    return [
        Route("/", page),
        Route("/characters.webp", characters),
        *(file(name) for name in ("worker.js", "manifest.webmanifest", "icon.png")),
        Mount("/assets", StaticFiles(directory=WEB / "assets")),
    ]


async def body(request: Request) -> object:
    try:
        return cast(object, await request.json())
    except ValueError:
        return None


async def say(_: Request, error: Exception) -> Response:
    assert isinstance(error, HTTPException)  # noqa: S101
    return JSONResponse({"said": error.detail}, error.status_code)


def create_app(door: Door) -> Starlette:
    @contextlib.asynccontextmanager
    async def watching(_: Starlette) -> AsyncGenerator[None]:
        tasks = [asyncio.create_task(door.watch_for_calls()), asyncio.create_task(door.watch_the_weather())]
        yield
        for task in tasks:
            task.cancel()
        await door.end_call()

    def route(path: str, method: str, handler: Handler, home: bool = True, forever: bool = False) -> Route:
        return Route(path, _with_key(handler, home, forever), methods=[method])

    app = Starlette(
        lifespan=watching,
        exception_handlers={HTTPException: say},
        routes=[
            *pages(door.home),
            route("/me", "GET", me, home=False),
            route("/open", "POST", open_door, home=False),
            route("/siri", "GET", siri, home=False, forever=True),
            route("/scene", "GET", scene, home=False),
            route("/paintings/{name}", "GET", painting, home=False),
            route("/about", "GET", about),
            route("/call", "GET", call),
            route("/camera", "GET", camera),
            route("/calls", "GET", list_calls),
            route("/calls/{since:int}", "DELETE", forget_call),
            route("/calls/{since:int}/picture", "GET", call_picture),
            route("/calls/{since:int}/film", "GET", call_film),
            route("/keys", "GET", list_keys),
            route("/keys", "POST", lend_key),
            route("/keys/{key_id:int}", "PATCH", show_way),
            route("/keys/{key_id:int}", "DELETE", take_back_key),
            route("/phones", "POST", add_phone),
            route("/phones", "DELETE", forget_phone),
            route("/faces", "GET", list_faces),
            route(
                "/faces/{name}", "POST", add_face, forever=True
            ),  # a face may open the door, and never ends
            route("/faces/{name}", "PATCH", let_face_open, forever=True),
            route("/faces/{name}/{photo:int}", "GET", face_photo),
            route("/faces/{name}/{photo:int}", "DELETE", remove_photo, forever=True),
            route("/faces/{name}", "DELETE", forget_face, forever=True),
        ],
    )
    app.state.door = door
    return app
