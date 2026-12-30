"""The building's Aptus portal: open the street door, ask if someone is calling, get a camera picture."""

import asyncio
import hashlib
import html
import re
from typing import cast

import httpx

# The portal answers with this grey "no picture" icon whenever nobody is calling.
NO_PICTURE = "f1297951"
HEADERS = {"Accept-Language": "sv-SE,sv;q=0.9", "User-Agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36"}


class PortalError(Exception):
    """The portal could not be reached, or did not do what we asked."""


class LoginRefused(PortalError):
    """Wrong username or password. Never retried, so we can't lock the account."""


class DoorStayedShut(PortalError):
    """The portal answered, and the door did not open."""


class NoAnswer(PortalError):
    """Nothing came back in time, so we can't know if it did what we asked."""


def _field(page: str, name: str) -> str:
    for tag in re.findall(r"<input[^>]*>", page):
        value = re.search(r'value="([^"]*)"', tag)
        if f'name="{name}"' in tag and value:
            return html.unescape(value[1])
    raise PortalError(f"the login page has no {name}")


def _words(page: str) -> str:
    return " ".join(html.unescape(re.sub("<[^>]*>", " ", page)).split())


def _scramble(password: str, salt: int) -> str:
    return "".join(chr(ord(letter) ^ salt) for letter in password)


class Portal:
    def __init__(
        self,
        url: str,
        door: int,
        username: str,
        password: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._door = door
        self._username = username
        self._password = password
        self._http = httpx.AsyncClient(
            base_url=url, headers=HEADERS, timeout=10, follow_redirects=True, transport=transport
        )
        self._logging_in = asyncio.Lock()
        self._logins = 0
        self._refused = False

    async def open_street_door(self) -> None:
        try:
            # Gives up before the page does, so the door never opens after we said it didn't.
            async with asyncio.timeout(15):
                answer = _json(await self._get(f"/Lock/UnlockEntryDoor/{self._door}"))
        except TimeoutError as error:
            raise NoAnswer("the portal is too slow") from error
        said = str(answer.get("StatusText", ""))
        if "upplåst" not in said:
            raise DoorStayedShut(said or "the portal did not say it opened")

    async def doors(self) -> dict[int, str]:
        """The street doors this login may open, by the number the portal knows them by. Opens nothing."""
        page = (await self._get("/Lock")).text
        found = re.findall(r'id="entranceDoor_(\d+)"[^>]*>(.*?)<button', page, re.DOTALL)
        return {int(number): _words(name) for number, name in found}

    async def is_someone_calling(self) -> bool:
        return _json(await self._get("/Lock/PollOngingCall")).get("Payload") == "true"

    async def picture(self) -> bytes | None:
        data = (await self._get(f"/Lock/WebCameraImageGrabber?doorId={self._door}")).content
        return None if hashlib.md5(data, usedforsecurity=False).hexdigest().startswith(NO_PICTURE) else data

    async def _get(self, path: str) -> httpx.Response:
        """One request. Only if the portal says we are logged out: log in, and ask once more."""
        logins = self._logins
        if logins:
            response = await self._send("GET", path)
            if not _logged_out(response):
                return response
        await self._log_in(logins)
        response = await self._send("GET", path)
        if _logged_out(response):
            raise PortalError("the portal logged us out again at once")
        return response

    async def _log_in(self, seen: int) -> None:
        async with self._logging_in:
            if self._logins != seen:
                return  # someone else logged in while we waited
            if self._refused:
                raise LoginRefused("the portal refused the login")
            page = (await self._send("GET", "/Account/Login")).text
            salt = _field(page, "PasswordSalt")
            form = {
                "DeviceType": "PC",
                "DesktopSelected": "true",
                "__RequestVerificationToken": _field(page, "__RequestVerificationToken"),
                "UserName": self._username,
                "Password": self._password,
                "PwEnc": _scramble(self._password, int(salt)),
                "PasswordSalt": salt,
            }
            if _logged_out(await self._send("POST", "/Account/Login", form)):
                self._refused = True
                raise LoginRefused("the portal refused the login")
            self._logins += 1

    async def _send(self, method: str, path: str, form: dict[str, str] | None = None) -> httpx.Response:
        try:
            response = await self._http.request(method, path, data=form)
            return response.raise_for_status()
        except httpx.ReadTimeout as error:
            raise NoAnswer("the portal is too slow") from error
        except httpx.HTTPError as error:
            raise PortalError(f"the portal is not answering ({type(error).__name__})") from error


def _logged_out(response: httpx.Response) -> bool:
    """It answers with the login page, or in JSON. The page with the doors has that word in its script too."""
    if "<html" in response.text or "<form" in response.text:
        return 'name="PasswordSalt"' in response.text
    return '"Unauthorize"' in response.text


def _json(response: httpx.Response) -> dict[str, object]:
    try:
        answer = cast(object, response.json())
    except ValueError:
        answer = None
    if not isinstance(answer, dict):
        raise PortalError("the portal gave an answer we don't understand")
    return cast(dict[str, object], answer)
