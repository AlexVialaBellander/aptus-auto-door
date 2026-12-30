"""The first visit to a door without a home/ folder. It asks for the portal login on its own page, so nobody
has to write that in a file or a chat. Until someone paints the house, it shows the street of the example."""

import asyncio
import contextlib
import os
import re
import secrets
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
from typing import Annotated

import httpx
import uvicorn
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError
from starlette.applications import Starlette
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from .app import body, pages, say
from .aptus import Portal
from .building import LoginRefused, PortalError
from .faces import recogniser
from .home import Home, Part, PortalLogin, Town
from .keys import Keys

ADDRESS = re.compile(r"(https?://)?([\w.-]+(?::\d+)?)(/\S*?AptusPortal\b)?", re.IGNORECASE)
TOWNS = "https://geocoding-api.open-meteo.com/v1/search"  # free, and needs no account
SHORTEST = 16  # characters in DOOR_SETUP, so nobody can guess it


class Typed(Part):
    """What someone typed, instead of a home/ and a .env."""

    asked: str  # which DOOR_SETUP it was for, scrambled
    address: str
    link: str
    portal: PortalLogin
    town: Town
    username: str
    password: str = Field(repr=False)

    def home(self, street: Home) -> Home:
        mine = {"address": self.address, "link": self.link, "portal": self.portal, "town": self.town}
        return street.model_copy(update={**mine, "way": None})

    def keep(self, file: Path) -> None:
        file.touch(mode=0o600)
        file.write_text(self.model_dump_json())

    def login(self) -> Portal:
        return Portal(self.portal.url, self.portal.door, self.username, self.password)


class Answers(BaseModel):
    """The same, as the page sends it."""

    model_config = ConfigDict(str_strip_whitespace=True)
    url: str
    username: str
    password: Annotated[str, StringConstraints(strip_whitespace=False)]
    door: int
    address: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    town: Annotated[str, StringConstraints(min_length=1)]
    name: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    link: str


class Place(BaseModel):
    latitude: float
    longitude: float


class Places(BaseModel):
    results: list[Place] = []


def typed(file: Path) -> Typed | None:
    """None if nobody did yet, or if DOOR_SETUP has changed since: then the portal has a new password."""
    code = os.environ.get("DOOR_SETUP")
    found = Typed.model_validate_json(file.read_text()) if file.exists() else None
    return None if found and code and found.asked != _scrambled(code) else found


def ask(street: Home, keys: Keys, file: Path, host: str, port: int) -> Typed:
    """A small service of its own, for as long as it takes to type it all in."""
    code = os.environ.get("DOOR_SETUP")
    if code and len(code) < SHORTEST:
        raise SystemExit(f"DOOR_SETUP needs {SHORTEST} characters or more.")
    if not code:
        code = secrets.token_urlsafe(24)
        print(f"Set it up at http://localhost:{port}/#{code}", flush=True)

    def done() -> None:
        server.should_exit = True

    app = create_setup(Setup(street, keys, code, file, done))
    server = uvicorn.Server(uvicorn.Config(app, host, port, access_log=False, log_level="warning"))
    server.run()
    found = typed(file)
    if found is None:
        raise SystemExit("Nobody has set it up yet.")
    return found


@dataclass
class Setup:
    street: Home
    keys: Keys
    code: str
    file: Path
    done: Callable[[], None]
    transport: httpx.AsyncBaseTransport | None = None  # to the portal and the map

    async def me(self, _: Request) -> Response:
        return JSONResponse({"said": "Nobody lives here yet.", "key": "setup"}, 401)

    async def doors(self, request: Request) -> Response:
        """Tries the login, once, and says which doors it opens. Opens nothing."""
        match await body(request):
            case {"url": str(url), "username": str(username), "password": str(password)}:
                portal = Portal(portal_url(url), 0, username.strip(), password, self.transport)
            case _:
                raise HTTPException(422, "It needs an address, a username and a password.")
        try:
            found = await portal.doors()
        except LoginRefused as error:
            raise HTTPException(422, "Wrong username or password.") from error
        except (PortalError, httpx.InvalidURL) as error:
            raise HTTPException(502, "No Aptus login at that address.") from error
        if not found:
            raise HTTPException(422, "This login opens no street door.")
        return JSONResponse([{"door": door, "name": name} for door, name in found.items()])

    async def move_in(self, request: Request) -> Response:
        """Keeps it all, and gives them the first key."""
        try:
            said = Answers.model_validate_json(await request.body())
        except ValidationError as error:
            raise HTTPException(422, "It needs a street, a town and your name.") from error
        answers = Typed(
            asked=_scrambled(self.code),
            address=said.address,
            link=said.link,
            portal=PortalLogin(url=portal_url(said.url), door=said.door),
            town=await find(said.town, self.transport),
            username=said.username,
            password=said.password,
        )
        await asyncio.to_thread(answers.keep, self.file)
        key = self.keys.lend(said.name, ends=None, home=True)
        self.done()
        return JSONResponse({"secret": key.secret}, 201)


def create_setup(setup: Setup) -> Starlette:
    @contextlib.asynccontextmanager
    async def getting_the_model(_: Starlette) -> AsyncGenerator[None]:
        """Meanwhile, so nobody has to wait for it afterwards."""

        async def get() -> None:
            with contextlib.suppress(httpx.HTTPError, ValueError):
                await asyncio.to_thread(recogniser)

        task = asyncio.create_task(get())
        yield
        await task

    def with_code(path: str, method: str, handler: Callable[[Request], Awaitable[Response]]) -> Route:
        async def checked(request: Request) -> Response:
            given = request.headers.get("x-door-key", "")
            if not secrets.compare_digest(given.encode(), setup.code.encode()):
                why = {"said": "This link doesn't work.", "key": "unknown" if given else "none"}
                return JSONResponse(why, 401)
            return await handler(request)

        return Route(path, checked, methods=[method])

    return Starlette(
        lifespan=getting_the_model,
        exception_handlers={HTTPException: say},
        routes=[
            *pages(setup.street),
            with_code("/me", "GET", setup.me),
            with_code("/setup/doors", "POST", setup.doors),
            with_code("/setup", "POST", setup.move_in),
        ],
    )


def portal_url(copied: str) -> str:
    """Whatever page of the portal they were on when they copied its address."""
    found = ADDRESS.match(copied.strip())
    if found is None:
        raise HTTPException(422, "That isn't a web address.")
    return f"{found[1] or 'https://'}{found[2]}{found[3] or '/AptusPortal'}"


async def find(town: str, transport: httpx.AsyncBaseTransport | None = None) -> Town:
    """Where it is, for the weather."""
    try:
        async with httpx.AsyncClient(timeout=10, transport=transport) as web:
            answer = (await web.get(TOWNS, params={"name": town, "count": 1})).raise_for_status()
        found = Places.model_validate_json(answer.content).results
    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, "Can't look up the town right now. Try again.") from error
    if not found:
        raise HTTPException(422, "I can't find that town.")
    return Town(latitude=found[0].latitude, longitude=found[0].longitude)


def _scrambled(code: str) -> str:
    return sha256(code.encode()).hexdigest()
