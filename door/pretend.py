"""A stand-in for a building's portal, with the same pages and answers as a real one. Nothing opens.
The tests use it, and so does `python -m door pretend`."""

import asyncio
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import parse_qsl

import httpx
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import Route

from .aptus import Portal

NO_PICTURE = Path(__file__).parent / "no_picture.png"  # what the portal sends when nobody is calling
LOGIN = """<form><input name="__RequestVerificationToken" type="hidden" value="tok" />
<input id="PasswordSalt" name="PasswordSalt" type="hidden" value="77" /><input name="UserName" /></form>"""
SALT = 77
LOCK = """<html><div id="entranceDoor_DOOR"><div>Entr&#233;<br /><span>Street door</span></div>
<button>L&#229;s upp</button></div><script>if (status == "Unauthorize") logIn()</script></html>"""


@dataclass
class FakePortal:
    door: int = 6
    username: str = "anna"
    password: str = "secret"  # noqa: S105
    says: str = "Dörren är upplåst"
    session: str | None = None
    logins: int = 0
    opened: int = 0
    photo: bytes | None = None
    calling: bool = False
    slow: float = 0  # seconds before it answers
    odd: bool = False  # answers with something that makes no sense
    broken: str = ""  # the one thing that answers with an error

    async def login(self, request: Request) -> Response:
        if request.method == "GET":
            return HTMLResponse(LOGIN)
        self.logins += 1
        form = dict(parse_qsl((await request.body()).decode()))
        scrambled = "".join(chr(ord(c) ^ SALT) for c in self.password)
        if (form["UserName"], form["PwEnc"], form["__RequestVerificationToken"]) != (
            self.username,
            scrambled,
            "tok",
        ):
            return HTMLResponse(LOGIN)
        self.session = f"session-{self.logins}"
        response = HTMLResponse("<h1>Welcome</h1>")
        response.set_cookie("session", self.session)
        return response

    async def lock(self, request: Request) -> Response:
        if self.session is None or request.cookies.get("session") != self.session:
            return JSONResponse(
                {"HeaderStatusText": "Unauthorize", "redirectUrl": "/AptusPortal/Account/Login"}
            )
        if self.broken and request.path_params.get("what", "").startswith(self.broken):
            return Response(status_code=500)
        match request.path_params.get("what", ""):
            case "":
                return HTMLResponse(LOCK.replace("DOOR", str(self.door)))
            case what if what == f"UnlockEntryDoor/{self.door}":
                await asyncio.sleep(self.slow)
                self.opened += self.says == "Dörren är upplåst"
                return JSONResponse({"StatusText": self.says, "HeaderStatusText": "Status"})
            case "PollOngingCall":
                if self.odd:
                    return JSONResponse(None)
                return JSONResponse({"status": "OK", "Payload": "true" if self.calling else "false"})
            case "WebCameraImageGrabber":
                live = self.calling and self.photo
                return Response(self.photo if live else NO_PICTURE.read_bytes(), media_type="image/jpg")
            case _:
                return Response(status_code=404)

    def app(self) -> Starlette:
        login = Route("/AptusPortal/Account/Login", self.login, methods=["GET", "POST"])
        lock = [Route(f"/AptusPortal/Lock{rest}", self.lock) for rest in ("", "/{what:path}")]
        return Starlette(routes=[login, *lock])

    def transport(self) -> httpx.ASGITransport:
        """How a Portal reaches this one: without a network."""
        return httpx.ASGITransport(self.app())


def portal_of(fake: FakePortal, password: str = "secret") -> Portal:  # noqa: S107
    return Portal("http://portal/AptusPortal", fake.door, "anna", password, fake.transport())
