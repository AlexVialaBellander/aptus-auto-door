"""python -m door                runs the service, with the portal login in DOOR_USERNAME and DOOR_PASSWORD
python -m door doors          the street doors that login may open, to pick one for home.toml. Opens nothing
python -m door lend Anna      a key for someone who lives here: open the link it prints on their phone
python -m door pretend        nothing is real, so nothing opens. `pretend snow-grey` shows that weather"""

import asyncio
import logging
import os
import sys
import time
from collections.abc import Awaitable, Callable
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import PlainTextResponse, Response
from starlette.routing import Route

from .app import Door, create_app
from .aptus import Portal, PortalError
from .calls import Calls
from .faces import Faces
from .home import Home, load
from .keys import Keys
from .pretend import FakePortal, portal_of
from .push import Push
from .scene import Scene

ROOT = Path(__file__).parent.parent
PORT = 8460


def link(home: Home, secret: str) -> str:
    return f"{home.link or f'http://localhost:{PORT}'}/#{secret}"


def real_portal(home: Home) -> Portal:
    username, password = (os.environ.get(name) for name in ("DOOR_USERNAME", "DOOR_PASSWORD"))
    if not username or not password:
        sys.exit("Put the portal login in DOOR_USERNAME and DOOR_PASSWORD: cp .env.example .env")
    return Portal(home.portal.url, home.portal.door, username, password)


def make(
    home: Home, portal: Portal, data: Path, weather: Callable[[], Awaitable[Scene]] | None = None
) -> Door:
    faces, calls, push = Faces(data / "faces"), Calls(data / "calls"), Push(data / "push.pem")
    return Door(home, portal, Keys(data / "keys.sqlite"), faces, calls, push, weather=weather)


def serve(app: Starlette) -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    host = os.environ.get("DOOR_HOST", "127.0.0.1")
    uvicorn.run(app, host=host, port=PORT, access_log=False, log_level="warning")


def pretend(home: Home, painting: str | None) -> None:
    """With an empty folder and a portal of our own. GET /ring, and someone calls for 20 seconds."""
    home = home.model_copy(update={"link": None})
    visitor = home.folder / "visitor.jpg"
    portal = FakePortal(photo=visitor.read_bytes() if visitor.exists() else None)

    async def weather() -> Scene:
        light = (painting or "").split("-")[-1]
        falling = "snow" if painting == "snow-grey" else "rain" if light == "wet" else "nothing"
        return Scene(painting or "", falling, "")

    async def ring(_: Request) -> Response:
        portal.calling = True
        asyncio.get_running_loop().call_later(20, setattr, portal, "calling", False)
        return PlainTextResponse("Someone is at the door.")

    with TemporaryDirectory() as folder:
        door = make(home, portal_of(portal), Path(folder), weather if painting else None)
        app = create_app(door)
        app.router.routes.insert(0, Route("/ring", ring))
        way = home.way is not None
        print(f"Your key    {link(home, door.keys.lend('Anna', ends=None, home=True, way=way).secret)}")
        print(f"A guest's   {link(home, door.keys.lend('Oskar', int(time.time()) + 7200, way=way).secret)}")
        print(f"Ring        http://localhost:{PORT}/ring", flush=True)
        serve(app)


def main() -> None:
    home = load(ROOT / "home")
    data = ROOT / "data"
    data.mkdir(mode=0o700, exist_ok=True)
    match sys.argv[1:]:
        case []:
            serve(create_app(make(home, real_portal(home), data)))
        case ["doors"]:
            try:
                for number, name in asyncio.run(real_portal(home).doors()).items():
                    print(f"door = {number}  # {name}")
            except PortalError as error:
                sys.exit(f"{error}")
        case ["lend", name]:
            print(link(home, Keys(data / "keys.sqlite").lend(name, ends=None, home=True).secret))
        case ["pretend", *painting] if len(painting) < 2:
            pretend(home, painting[0] if painting else None)
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
