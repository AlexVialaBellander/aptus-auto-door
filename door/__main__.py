"""python -m door                runs the service, with the portal login in DOOR_USERNAME and DOOR_PASSWORD.
                              Without a home/ folder it first asks for all of that on its own page
python -m door doors          the street doors that login may open, to pick one for home.toml. Opens nothing
python -m door lend Anna      a key for someone who lives here: open the link it prints on their phone
python -m door pretend        only the weather is real, nothing opens. `pretend snow-grey` picks that too"""

import asyncio
import logging
import os
import sys
import time
from collections.abc import Awaitable, Callable
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory

import uvicorn
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import PlainTextResponse, Response
from starlette.routing import Route

from . import setup
from .app import Door, create_app
from .aptus import Portal
from .building import Building, PortalError
from .calls import Calls
from .faces import DATA, Faces
from .home import Home, load
from .keys import Keys
from .pretend import FakePortal, portal_of
from .push import Push
from .scene import SCENES, Scene

ROOT = Path(__file__).parent.parent
OURS, EXAMPLE = ROOT / "home", ROOT / "example"
TYPED = DATA / "home.json"  # what someone typed on the page, if there is no home/
HOST = os.environ.get("DOOR_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8460"))


def link(home: Home, secret: str) -> str:
    return f"{home.link or f'http://localhost:{PORT}'}/#{secret}"


def aptus(home: Home) -> Portal:
    username, password = (os.environ.get(name) for name in ("DOOR_USERNAME", "DOOR_PASSWORD"))
    if not username or not password:
        sys.exit("Put the portal login in DOOR_USERNAME and DOOR_PASSWORD: cp .env.example .env")
    return Portal(home.portal.url, home.portal.door, username, password)


def make(
    home: Home, portal: Building, data: Path, weather: Callable[[], Awaitable[Scene]] | None = None
) -> Door:
    if home.missing:
        sys.exit(f"{home.paintings} lacks {', '.join(home.missing)}. docs/home.md says how to make them.")
    faces, calls, push = Faces(data / "faces"), Calls(data / "calls"), Push(data / "push.pem")
    return Door(home, portal, Keys(data / "keys.sqlite"), faces, calls, push, weather=weather)


def serve(app: Starlette) -> None:
    uvicorn.run(app, host=HOST, port=PORT, access_log=False, log_level="warning")


def pretend_scene(painting: str) -> Scene:
    falls = "rain" if painting.endswith("wet") else "snow" if painting == "snow-grey" else "nothing"
    return Scene(painting, falls, "")


def pretend(home: Home, painting: str | None) -> None:
    """With an empty folder and a portal of our own. GET /ring, and someone calls for 20 seconds."""
    if painting and painting not in SCENES:
        sys.exit(f"The weather can be {', '.join(SCENES)}.")
    home = home.model_copy(update={"link": None})
    visitor = home.folder / "visitor.jpg"
    portal = FakePortal(home.portal.door, photo=visitor.read_bytes() if visitor.exists() else None)

    async def weather() -> Scene:
        return pretend_scene(painting or "")

    async def ring(_: Request) -> Response:
        portal.calling = True
        asyncio.get_running_loop().call_later(20, setattr, portal, "calling", False)
        return PlainTextResponse("Someone is at the door.")

    with TemporaryDirectory() as folder:
        if (home.folder / "faces").exists():
            copytree(home.folder / "faces", Path(folder) / "faces")
        door = make(home, portal_of(portal), Path(folder), weather if painting else None)
        app = create_app(door)

        async def change(request: Request) -> Response:
            wanted = request.path_params["painting"]
            if wanted not in SCENES:
                return PlainTextResponse(f"It can be {', '.join(SCENES)}.", 404)
            door.scene = pretend_scene(wanted)
            return PlainTextResponse("Now load the page again.")

        app.router.routes[:0] = [Route("/ring", ring), Route("/weather/{painting}", change)]
        way = home.way is not None
        print(f"Your key    {link(home, door.keys.lend('Anna', ends=None, home=True, way=way).secret)}")
        print(f"A guest's   {link(home, door.keys.lend('Oskar', int(time.time()) + 7200, way=way).secret)}")
        print(f"Ring        http://localhost:{PORT}/ring")
        print(f"Weather     http://localhost:{PORT}/weather/snow-grey", flush=True)
        serve(app)


def here() -> Home:
    """As far as we know it, without asking anyone. Before someone set it up it is the example."""
    if OURS.exists():
        return load(OURS)
    typed, street = setup.typed(TYPED), load(EXAMPLE)
    return typed.home(street) if typed else street


def settle() -> tuple[Home, Building]:
    """From home/ and .env. Without a home/, from what someone types on the page that then asks for it."""
    if OURS.exists():
        home = load(OURS)
        return home, aptus(home)  # not Aptus? Yours goes here, see door/building.py
    street = load(EXAMPLE)
    typed = setup.typed(TYPED) or setup.ask(street, Keys(DATA / "keys.sqlite"), TYPED, HOST, PORT)
    return typed.home(street), typed.login()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    DATA.mkdir(mode=0o700, exist_ok=True)
    match sys.argv[1:]:
        case []:
            serve(create_app(make(*settle(), DATA)))
        case ["doors"]:
            try:
                for number, name in asyncio.run(aptus(here()).doors()).items():
                    print(f"door = {number}  # {name}")
            except PortalError as error:
                sys.exit(f"{error}")
        case ["lend", name]:
            print(link(here(), Keys(DATA / "keys.sqlite").lend(name, ends=None, home=True).secret))
        case ["pretend", *painting] if len(painting) < 2:
            pretend(here(), painting[0] if painting else None)
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
