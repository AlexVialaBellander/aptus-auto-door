import asyncio
import json
import os
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode
from collections.abc import Callable, Iterator
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import cv2
import http_ece
import httpx
import numpy as np
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from starlette.testclient import TestClient

from door import faces
from door.app import Door, create_app
from door.calls import KEPT, Calls
from door.faces import Faces, Seen
from door.home import load
from door.keys import Keys
from door.pretend import NO_PICTURE, FakePortal, portal_of
from door.push import Push
from door.scene import Scene, scene
from door.setup import Setup, create_setup, portal_url, typed

HOME = load(Path(__file__).parent.parent / "example")

PEOPLE = Path(os.environ.get("LFW", "/nowhere")) / "lfw_funneled"
BLAIR = [PEOPLE / "Tony_Blair" / f"Tony_Blair_{n:04d}.jpg" for n in (1, 2, 3)]
AGASSI = PEOPLE / "Andre_Agassi" / "Andre_Agassi_0001.jpg"
needs_photos = pytest.mark.skipif(not PEOPLE.exists(), reason="set LFW to the unpacked photo set")

NO_PICTURE_YET = {"calling": True, "names": [], "picture": False, "let_in": False}

type Phone = Callable[..., httpx.Response]
RAIN = Scene("autumn-wet", "rain", "9° · Rain · Dark 18:10")


async def rain() -> Scene:
    return RAIN


class OurPhone:
    def __init__(self, name: str) -> None:
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.auth = os.urandom(16)
        self.told: list[str] = []
        self.opens, self.gone = "", False
        public = self.key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
        text = [urlsafe_b64encode(part).decode().rstrip("=") for part in (public, self.auth)]
        self.asks = {
            "endpoint": f"https://apple.example/{name}",
            "keys": {"p256dh": text[0], "auth": text[1]},
        }


class House:
    def __init__(self, folder: Path, password: str = "secret") -> None:
        self.portal = FakePortal()
        portal = portal_of(self.portal, password)
        self.keys = Keys(folder / "keys.sqlite")
        self.push = Push(folder / "push.pem")
        self.push.http = httpx.AsyncClient(transport=httpx.MockTransport(self.deliver))
        self.phones: dict[str, OurPhone] = {}
        faces, calls = Faces(folder / "faces"), Calls(folder / "calls")
        self.door = Door(HOME, portal, self.keys, faces, calls, self.push, every=0.02, weather=rain)
        self.client = TestClient(create_app(self.door))

    def phone(self, secret: str) -> Phone:
        def ask(method: str, path: str, **more: object) -> httpx.Response:
            return self.client.request(method, path, headers={"x-door-key": secret}, **more)

        return ask

    def deliver(self, sent: httpx.Request) -> httpx.Response:
        """Apple. Here every phone unlocks what it gets with its own key."""
        phone = self.phones[str(sent.url)]
        if phone.gone:
            return httpx.Response(410)
        claims = json.loads(
            urlsafe_b64decode(sent.headers["authorization"].split("t=")[1].split(".")[1] + "==")
        )
        assert claims["aud"] == "https://apple.example" and claims["exp"] > time.time()
        told = json.loads(http_ece.decrypt(sent.content, private_key=phone.key, auth_secret=phone.auth))
        phone.told.append(told["title"])
        phone.opens = told["url"]
        return httpx.Response(201)

    def wait(self, ready: Callable[[], bool]) -> bool:
        end = time.time() + 5
        while time.time() < end and not ready():
            time.sleep(0.02)
        return ready()


@pytest.fixture
def house(tmp_path: Path) -> Iterator[House]:
    made = House(tmp_path)
    with made.client:
        yield made


@pytest.fixture
def anna(house: House) -> Phone:
    return house.phone(house.keys.lend("Anna", None, home=True).secret)


def lend(anna: Phone, name: str, ends: int | None = None, home: bool = False, way: bool = False) -> str:
    return anna("POST", "/keys", json={"name": name, "ends": ends, "home": home, "way": way}).json()["secret"]


def test_a_lent_key_opens_the_door_until_it_runs_out(
    house: House, anna: Phone, monkeypatch: pytest.MonkeyPatch
):
    oskar = house.phone(lend(anna, "Oskar", ends=int(time.time()) + 3600))
    assert oskar("POST", "/open").status_code == 200
    assert house.portal.opened == 1
    assert oskar("POST", "/open").status_code == 200
    uses = {key["name"]: key["uses"] for key in anna("GET", "/keys").json()}
    assert uses["Anna"] == [] and len(uses["Oskar"]) == 2
    assert all(abs(at - time.time()) < 5 for at in uses["Oskar"])
    later = time.time() + 3601
    monkeypatch.setattr("door.keys.time.time", lambda: later)
    refused = oskar("POST", "/open")
    assert (refused.status_code, refused.json()["key"], refused.json()["name"]) == (401, "ended", "Oskar")
    assert [k["name"] for k in anna("GET", "/keys").json()] == ["Anna"]
    assert house.portal.opened == 2


def test_a_key_taken_back_stops_at_once(house: House, anna: Phone):
    oskar = house.phone(lend(anna, "Oskar"))
    key = oskar("GET", "/me").json()
    assert anna("DELETE", f"/keys/{key['id']}").status_code == 204
    assert oskar("POST", "/open").status_code == 401
    assert oskar("GET", "/me").json()["key"] == "ended"
    assert [k["name"] for k in anna("GET", "/keys").json()] == ["Anna"]
    assert house.portal.opened == 0


def test_without_a_working_key_you_learn_nothing_about_the_house(house: House, anna: Phone):
    ended = house.phone(house.keys.lend("Oskar", ends=1).secret)
    for ask, why in [(house.client.request, "none"), (house.phone("wrong"), "unknown"), (ended, "ended")]:
        for path in ("/me", "/scene", "/paintings/winter-night"):
            answer = ask("GET", path)
            assert (answer.status_code, answer.json()["key"]) == (401, why), path
            assert "Cherry" not in answer.text
    assert anna("GET", "/me").json()["address"].startswith("Cherry")


def test_a_guest_sees_the_painting_for_the_weather(house: House, anna: Phone):
    oskar = house.phone(lend(anna, "Oskar"))
    assert house.wait(lambda: oskar("GET", "/scene").json()["painting"] == "autumn-wet")
    assert oskar("GET", "/scene").json() == {
        "painting": RAIN.painting, "falling": RAIN.falling, "weather": RAIN.weather,
        "night": "autumn-night",
    }  # fmt: skip
    autumn = oskar("GET", "/paintings/autumn-wet")
    assert autumn.content[8:12] == b"WEBP"
    house.client.headers["if-none-match"] = autumn.headers["etag"]
    assert oskar("GET", "/paintings/autumn-wet").status_code == 304
    for name in ("nothing", "..%2Fdata%2Fkeys", "%2e%2e%2fREADME"):
        assert oskar("GET", f"/paintings/{name}").status_code in (404, 405), name


def test_every_day_and_every_sky_has_a_painting(tmp_path: Path):
    painted = {file.stem for file in HOME.paintings.glob("*-*.webp")}
    needed = {
        scene(date(2027, 1, 1) + timedelta(days=day), code, is_day, snow, 0, "").painting
        for day in range(365) for code in range(100) for is_day in (True, False) for snow in (0, 5)
    }  # fmt: skip
    assert painted == needed
    assert all(HOME.painting(name) == name for name in needed)

    # A home with two paintings shows the one that is closest, and first of all day or night.
    (tmp_path / "paintings").mkdir()
    for name in ("summer-sun", "winter-night", "doorway"):
        (tmp_path / "paintings" / f"{name}.webp").touch()
    few = HOME.model_copy(update={"folder": tmp_path})
    assert (few.painting("winter-wet"), few.painting("summer-night")) == ("summer-sun", "winter-night")


def test_the_page_knows_where_the_door_is_but_not_whose(house: House):
    page = house.client.get("/").text
    street = json.loads(page.split('id="street">')[1].split("</script>")[0])
    assert street["door"] == [list(corner) for corner in HOME.street.door]
    assert not {"looks", "hall"} & {*street, *street["tree"]}
    assert "Cherry" not in page
    assert house.client.get("/characters.webp").content[8:12] == b"WEBP"


def test_a_building_without_aptus(tmp_path: Path):
    """The three things in door/building.py are all it takes."""

    class Relay:
        opened = 0

        async def open_street_door(self) -> None:
            self.opened += 1

        async def is_someone_calling(self) -> bool:
            return False

        async def picture(self) -> bytes | None:
            return None

    relay, keys = Relay(), Keys(tmp_path / "keys.sqlite")
    faces, calls = Faces(tmp_path / "faces"), Calls(tmp_path / "calls")
    door = Door(HOME, relay, keys, faces, calls, Push(tmp_path / "push.pem"), every=0.02, weather=rain)
    ours = {"x-door-key": keys.lend("Anna", None, home=True).secret}
    with TestClient(create_app(door)) as client:
        assert client.post("/open", headers=ours).json() == {"said": "The door is open."}
        assert client.get("/call", headers=ours).json()["calling"] is False
    assert relay.opened == 1


def test_the_portal_says_which_doors_there_are():
    assert asyncio.run(portal_of(FakePortal()).doors()) == {6: "Entré Street door"}


@pytest.mark.parametrize(
    ("day", "code", "is_day", "snow", "painting", "falling"),
    [
        (date(2026, 12, 29), 3, False, 0, "winter-night", "nothing"),
        (date(2026, 12, 29), 73, True, 4, "snow-grey", "snow"),
        (date(2026, 7, 1), 0, True, 0, "summer-sun", "nothing"),
        (date(2026, 10, 10), 63, True, 0, "autumn-wet", "rain"),
        (date(2026, 1, 10), 61, True, 4, "snow-grey", "rain"),
        (date(2026, 5, 5), 2, True, 0, "spring-sun", "nothing"),
    ],
)
def test_the_painting_fits_the_day(
    day: date, code: int, is_day: bool, snow: float, painting: str, falling: str
):
    now = scene(day, code, is_day, snow, 1.6, "Dark 15:32")
    assert (now.painting, now.falling) == (painting, falling)
    assert now.weather.startswith("2° · ")


def test_a_guest_can_only_open(house: House, anna: Phone):
    oskar = house.phone(lend(anna, "Oskar"))
    for method, path in [
        ("GET", "/call"), ("GET", "/camera"), ("GET", "/keys"), ("POST", "/keys"), ("DELETE", "/keys/1"),
        ("GET", "/faces"), ("POST", "/faces/Oskar"), ("GET", "/faces/Oskar/0"), ("DELETE", "/faces/Oskar"),
        ("GET", "/about"), ("GET", "/calls"), ("GET", "/calls/1/picture"), ("GET", "/calls/1/film"), ("DELETE", "/calls/1"),
    ]:  # fmt: skip
        assert oskar(method, path).status_code == 403, path
        assert house.client.request(method, path).status_code == 401, path
        assert house.phone("wrong")(method, path).status_code == 401, path
    assert house.client.post("/open").status_code == 401
    assert house.client.get("/open").status_code == 405
    assert house.portal.opened == 0


def test_someone_who_lives_here_can_lend_but_not_lock_themselves_out(house: House, anna: Phone):
    elsa = house.phone(lend(anna, "Elsa", home=True))
    assert house.phone(lend(elsa, "Mum"))("POST", "/open").status_code == 200
    assert elsa("DELETE", f"/keys/{elsa('GET', '/me').json()['id']}").status_code == 409


def test_a_key_that_ends_cannot_lend_a_longer_one(house: House, anna: Phone):
    soon = int(time.time()) + 3600
    sitter = house.phone(lend(anna, "Sitter", ends=soon, home=True))
    for ends, status in [(None, 422), (soon + 1, 422), (soon, 201)]:
        body = {"name": "Friend", "ends": ends, "home": True, "way": False}
        assert sitter("POST", "/keys", json=body).status_code == status


def test_a_key_that_ends_cannot_touch_what_lasts_longer(house: House, anna: Phone):
    soon = int(time.time()) + 3600
    sitter = house.phone(lend(anna, "Sitter", ends=soon, home=True))
    lend(anna, "Guest", ends=soon - 60)
    ids = {key["name"]: key["id"] for key in anna("GET", "/keys").json()}
    assert {key["name"] for key in sitter("GET", "/keys").json()} == {"Sitter", "Guest"}
    assert sitter("DELETE", f"/keys/{ids['Anna']}").status_code == 403
    assert sitter("PATCH", f"/keys/{ids['Anna']}", json={"way": True}).status_code == 403
    assert sitter("DELETE", f"/keys/{ids['Guest']}").status_code == 204
    for method, body in (
        ("POST", {"content": b"photo"}),
        ("PATCH", {"json": {"opens": True}}),
        ("DELETE", {}),
    ):
        assert sitter(method, "/faces/Anna", **body).status_code == 403  # a face could open the door for good
    assert anna("GET", "/me").status_code == 200


def test_bad_keys_are_refused(anna: Phone):
    now = int(time.time())
    good = {"name": "x", "ends": None, "home": False, "way": False}
    for wrong in ({"name": " "}, {"name": "x" * 41}, {"ends": now - 1}, {"ends": "soon"}, {"way": "yes"}):
        assert anna("POST", "/keys", json=good | wrong).status_code == 422, wrong
    for body in ({}, []):
        assert anna("POST", "/keys", json=body).status_code == 422, body


def test_a_key_can_be_sent_again_but_only_by_someone_who_lives_here(house: House, anna: Phone):
    secret = lend(anna, "Oskar")
    assert [key["secret"] for key in anna("GET", "/keys").json() if key["name"] == "Oskar"] == [secret]
    assert house.phone(secret)("GET", "/keys").status_code == 403


def test_only_a_key_that_shows_the_way_up_gets_it(house: House, anna: Phone):
    friend, courier = house.phone(lend(anna, "Friend", way=True)), house.phone(lend(anna, "Courier"))
    assert friend("GET", "/me").json()["way_up"]["steps"][0]["what"] == HOME.way.steps[0].what
    assert friend("GET", "/paintings/way").status_code == 200
    for other in (courier, anna):
        assert other("GET", "/me").json()["way_up"] is None
        assert [other("GET", f"/paintings/{way}").status_code for way in ("way", "Way", "WAY")] == [404] * 3
    assert house.phone("nonsense")("GET", "/paintings/way").status_code == 401

    ids = {key["name"]: key["id"] for key in anna("GET", "/keys").json()}
    assert anna("PATCH", f"/keys/{ids['Friend']}", json={"way": False}).status_code == 204
    assert friend("GET", "/paintings/way").status_code == 404
    assert courier("PATCH", f"/keys/{ids['Courier']}", json={"way": True}).status_code == 403
    assert courier("GET", "/me").json()["way_up"] is None


def test_logs_in_again_when_the_portal_forgets_us_and_opens_once(house: House, anna: Phone):
    assert anna("POST", "/open").status_code == 200
    house.portal.session = "forgotten"
    assert anna("POST", "/open").status_code == 200
    assert house.portal.opened == 2


def test_only_says_open_when_the_portal_does(house: House, anna: Phone):
    house.portal.says = "Dörren kunde inte låsas upp"
    answer = anna("POST", "/open")
    assert (answer.status_code, house.portal.opened) == (502, 0)
    assert answer.json()["said"] == "Didn't open. Try again."
    house.portal.broken = "Unlock"
    assert anna("POST", "/open").json()["said"] == "The portal is down."
    assert all(key["uses"] == [] for key in anna("GET", "/keys").json())


def test_an_opening_that_takes_too_long_is_dropped(
    house: House, anna: Phone, monkeypatch: pytest.MonkeyPatch
):
    limit = asyncio.timeout
    monkeypatch.setattr("door.aptus.asyncio.timeout", lambda _: limit(0.05))
    house.portal.slow = 0.3
    assert anna("POST", "/open").json()["said"] == "No answer. Try the door."
    time.sleep(0.5)
    assert house.portal.opened == 0


def test_a_refused_login_is_tried_once(tmp_path: Path):
    house = House(tmp_path, password="old")
    with house.client:
        anna = house.phone(house.keys.lend("Anna", None, home=True).secret)
        said = [anna("POST", "/open").json()["said"] for _ in range(5)]
        assert said == ["The portal locked us out."] * 5
    assert house.portal.logins == 1


@needs_photos
def test_says_who_is_calling(house: House, anna: Phone):
    assert anna("POST", "/faces/Tony", content=BLAIR[0].read_bytes()).status_code == 201
    assert anna("GET", "/call").json() == {"calling": False}
    house.portal.photo, house.portal.calling = BLAIR[1].read_bytes(), True
    assert house.wait(lambda: anna("GET", "/call").json().get("names") == ["Tony"])
    assert anna("GET", "/camera").content == BLAIR[1].read_bytes()
    assert house.portal.opened == 0  # nobody switched it on
    house.portal.calling = False
    assert house.wait(lambda: anna("GET", "/call").json() == {"calling": False})
    assert anna("GET", "/camera").status_code == 404
    house.portal.photo, house.portal.calling = AGASSI.read_bytes(), True
    assert house.wait(lambda: anna("GET", "/call").json().get("picture") is True)
    assert anna("GET", "/call").json()["names"] == []


def test_it_keeps_listening_whatever_goes_wrong(house: House, anna: Phone, monkeypatch: pytest.MonkeyPatch):
    def full(*_: object) -> None:
        raise OSError("the disk is full")

    with monkeypatch.context() as broken:
        broken.setattr(house.door.calls, "started", full)
        house.portal.calling = True
        time.sleep(0.2)
        assert anna("GET", "/call").json() == {"calling": False}
    assert house.wait(lambda: anna("GET", "/call").json()["calling"])


def test_a_call_survives_a_broken_camera_and_odd_answers(house: House, anna: Phone):
    house.portal.odd = True
    assert not anna("GET", "/call").json()["calling"]
    time.sleep(0.1)
    house.portal.odd, house.portal.broken, house.portal.calling = False, "WebCamera", True
    assert house.wait(lambda: anna("GET", "/call").json() == NO_PICTURE_YET)


def seen_as(name: str, certain: bool = False) -> Seen:
    return Seen(name, certain)


def test_every_picture_goes_through_the_faces(house: House, anna: Phone, monkeypatch: pytest.MonkeyPatch):
    seen: list[bytes] = []
    looks = iter(
        [[seen_as("Tony")], [], [None], [seen_as("Anna")], [seen_as("Anna")]]
    )  # Tony only once, which is not enough

    def who(picture: bytes) -> list[Seen | None]:
        seen.append(picture)
        return next(looks, [])

    monkeypatch.setattr(house.door.faces, "who", who)
    house.portal.photo, house.portal.calling = grey(90), True
    assert house.wait(lambda: len(seen) >= 8)  # all through the call, not only at the start
    assert anna("GET", "/call").json()["names"] == ["Anna"]


def test_a_face_opens_the_door_once_and_only_if_it_may(
    house: House, anna: Phone, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    faces = house.door.faces
    monkeypatch.setattr("door.app.RATE", 50)
    for name in ("Anna", "Maja"):
        (tmp_path / "faces" / name).mkdir()
        faces._known[name] = []
    assert anna("PATCH", "/faces/Anna", json={"opens": True}).status_code == 204
    assert anna("PATCH", "/faces/Nobody", json={"opens": True}).status_code == 204
    assert anna("PATCH", "/faces/Anna", json={}).status_code == 422
    guest = house.phone(lend(anna, "Oskar"))
    assert guest("PATCH", "/faces/Anna", json={"opens": True}).status_code == 403
    opens = {face["name"]: face["opens"] for face in anna("GET", "/faces").json()}
    assert opens == {"Anna": True, "Maja": False}

    def ring(*looks: list[Seen | None]) -> int:
        """Shows these, then nobody. Answers how often the door opened."""
        left, before = [*looks], house.portal.opened
        monkeypatch.setattr(faces, "who", lambda _: left.pop(0) if left else [])
        house.portal.photo, house.portal.calling = grey(90), True
        assert house.wait(lambda: anna("GET", "/call").json()["calling"])
        assert house.wait(lambda: not left)
        time.sleep(0.1)
        house.portal.calling = False
        assert house.wait(lambda: not anna("GET", "/call").json()["calling"])
        return house.portal.opened - before

    sure, like = [seen_as("Anna", certain=True)], [seen_as("Anna")]
    assert ring(*[[seen_as("Maja", certain=True)]] * 6) == 0  # not switched on
    assert ring(*[like] * 6) == 0  # looks like Anna, not certain
    assert ring(sure, sure, [None], []) == 0  # certain, in too few pictures
    assert ring(sure, [None], sure, sure, sure, sure, sure) == 1
    last = anna("GET", "/calls").json()[0]
    assert (last["names"], last["let_in"]) == (["Anna"], True)
    house.portal.says = "Dörren kunde inte låsas upp"
    assert ring(*[sure] * 8) == 0
    assert anna("GET", "/calls").json()[0]["let_in"] is False
    assert anna("PATCH", "/faces/Anna", json={"opens": False}).status_code == 204
    house.portal.says = "Dörren är upplåst"
    assert ring(*[sure] * 6) == 0


def test_our_phones_are_told_but_not_the_one_that_did_it(
    house: House, anna: Phone, monkeypatch: pytest.MonkeyPatch
):
    maja = house.phone(lend(anna, "Maja", home=True))
    ours, hers = OurPhone("anna"), OurPhone("maja")
    house.phones = {phone.asks["endpoint"]: phone for phone in (ours, hers)}
    for ask, phone in ((anna, ours), (maja, hers), (anna, ours)):  # coming back is not news
        assert ask("POST", "/phones", json=phone.asks).status_code == 204
    on = "Notifications are on"
    assert house.wait(lambda: ours.told == [on] and hers.told == [on])
    assert ours.opens == f"/#{anna('GET', '/me').json()['secret']}"

    oskar = house.phone(lend(anna, "Oskar"))
    assert oskar("POST", "/phones", json=ours.asks).status_code == 403
    assert anna("POST", "/phones", json={**ours.asks, "endpoint": "http://127.0.0.1"}).status_code == 422
    assert oskar("POST", "/open").status_code == 200
    assert house.wait(lambda: len(ours.told) == 2 and len(hers.told) == 2)
    assert anna("POST", "/open").status_code == 200
    assert house.wait(lambda: len(hers.told) == 3)
    assert ours.told == [on, "Oskar opened the door"]
    assert hers.told == [on, "Oskar opened the door", "Anna opened the door"]
    house.portal.says = "Dörren kunde inte låsas upp"
    assert oskar("POST", "/open").status_code == 502

    monkeypatch.setattr("door.app.RATE", 5)
    monkeypatch.setattr(house.door.faces, "who", lambda _: [seen_as("Elsa"), seen_as("Anna")])
    house.portal.photo, house.portal.calling = grey(90), True
    assert house.wait(lambda: len(ours.told) == 3)
    time.sleep(1.2)
    assert ours.told[2:] == ["Anna and Elsa are at the door"]
    house.door.call.let_in = "Elsa"
    assert house.wait(lambda: len(ours.told) == 4)
    house.portal.calling = False
    assert house.wait(lambda: not anna("GET", "/call").json()["calling"])
    assert ours.told[2:] == ["Anna and Elsa are at the door", "Elsa was let in"]

    hers.gone, house.portal.says = True, "Dörren är upplåst"
    assert oskar("POST", "/open").status_code == 200
    assert house.wait(lambda: len(house.keys.phones()) == 1)
    assert anna("DELETE", "/phones", json={"endpoint": ours.asks["endpoint"]}).status_code == 204
    assert house.keys.phones() == []


def test_siri_gets_a_shortcut_for_a_key_that_never_ends(
    house: House, anna: Phone, monkeypatch: pytest.MonkeyPatch
):
    made: list[tuple[str, str]] = []
    monkeypatch.setattr("door.app.CAN_SIGN", True)
    monkeypatch.setattr("door.app.make_shortcut", lambda *of: made.append(of) or b"signed")
    assert anna("GET", "/siri").json()["said"] == "No public address yet"
    house.door.home = HOME.model_copy(update={"link": "https://door.example"})
    assert house.phone(lend(anna, "Oskar", ends=int(time.time()) + 3600))("GET", "/siri").status_code == 403
    friend = lend(anna, "Friend")
    assert house.phone(friend)("GET", "/siri").content == b"signed"
    assert made == [("https://door.example", friend)]


def test_a_call_without_a_picture_says_so(house: House, anna: Phone):
    house.portal.calling = True
    assert house.wait(lambda: anna("GET", "/call").json() == NO_PICTURE_YET)


def grey(light: int) -> bytes:
    return cv2.imencode(".jpg", np.full((241, 321, 3), light, np.uint8))[1].tobytes()


def test_a_call_is_filmed_and_kept(house: House, anna: Phone, tmp_path: Path):
    house.portal.photo, house.portal.calling = grey(40), True
    assert house.wait(lambda: anna("GET", "/call").json().get("picture") is True)
    assert anna("GET", "/calls").json() == []  # not before it is over
    time.sleep(1.2)
    house.portal.photo = grey(220)
    time.sleep(1.2)
    house.portal.calling = False
    assert house.wait(lambda: len(anna("GET", "/calls").json()) == 1)
    seen = anna("GET", "/calls").json()[0]
    assert (seen["names"], seen["filmed"], 2 <= seen["until"] - seen["since"] <= 5) == ([], True, True)
    assert anna("GET", f"/calls/{seen['since']}/picture").content == grey(40)
    (tmp_path / "film.mp4").write_bytes(anna("GET", f"/calls/{seen['since']}/film").content)
    film = cv2.VideoCapture(str(tmp_path / "film.mp4"))
    light = [float(film.read()[1].mean()) for _ in range(int(film.get(cv2.CAP_PROP_FRAME_COUNT)))]
    assert 2 <= len(light) / film.get(cv2.CAP_PROP_FPS) <= 5
    assert light[0] < 60 and light[-1] > 200 and light == sorted(light, key=lambda one: one > 128)
    assert anna("DELETE", f"/calls/{seen['since']}").status_code == 204
    assert anna("GET", "/calls").json() == []
    assert [file.name for file in (tmp_path / "calls").iterdir()] == ["calls.sqlite"]


def test_old_calls_go_and_a_call_cut_short_still_counts(tmp_path: Path):
    now = int(time.time())
    calls = Calls(tmp_path)
    for since in (now - KEPT - 60, now - 600, now - 60):
        calls.started(since)
        calls.picture(since).write_bytes(b"photo")
        calls.film(since).write_bytes(b"film")
    calls.ended(now - 600, now - 570, ["Anna", "Maja"])
    again = Calls(tmp_path)  # a restart in the middle of the last call
    assert [(one.since, one.names, one.filmed) for one in again.all()] == [
        (now - 60, [], False), (now - 600, ["Anna", "Maja"], True)
    ]  # fmt: skip
    assert sorted(file.stem for file in tmp_path.glob("*.jpg")) == [str(now - 600), str(now - 60)]


def test_a_face_model_that_was_changed_is_refused(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    answer = httpx.Response(200, content=b"another model", request=httpx.Request("GET", faces.FILE))
    monkeypatch.setattr(httpx, "get", lambda *_, **__: answer)
    monkeypatch.setattr(faces, "RECOGNISE", tmp_path / "data" / "recognise.onnx")
    with pytest.raises(ValueError, match="isn't the file it was"):
        faces.recogniser()
    assert not (tmp_path / "data").exists()


@needs_photos
def test_faces_are_kept_and_forgotten(house: House, anna: Phone, tmp_path: Path):
    assert anna("POST", "/faces/Icon", content=NO_PICTURE.read_bytes()).status_code == 422
    assert anna("POST", "/faces/Junk", content=b"not a photo").status_code == 422
    assert anna("POST", "/faces/..%2Fout", content=BLAIR[0].read_bytes()).status_code in (404, 422)
    assert anna("POST", "/faces/..", content=BLAIR[0].read_bytes()).status_code in (404, 405, 422)
    assert anna("POST", "/faces/Åsa-Li", content=BLAIR[0].read_bytes()).status_code == 201
    assert Faces(tmp_path / "faces").names() == ["Åsa-Li"]  # still there after a restart
    assert anna("POST", "/faces/Åsa-Li", content=BLAIR[1].read_bytes()).status_code == 201
    assert anna("GET", "/faces").json() == [{"name": "Åsa-Li", "photos": 2, "opens": False}]
    assert [anna("GET", f"/faces/Åsa-Li/{n}").status_code for n in (0, 1, 2)] == [200, 200, 404]
    assert anna("DELETE", "/faces/Åsa-Li/2").status_code == 404
    assert anna("DELETE", "/faces/Åsa-Li/0").status_code == 204
    assert anna("GET", "/faces/Åsa-Li/0").content == BLAIR[1].read_bytes()  # the other one is left
    assert len(house.door.faces._known["Åsa-Li"]) == 1
    assert anna("DELETE", "/faces/Åsa-Li/0").status_code == 409  # the last one
    assert anna("POST", "/faces/Åsa-Li", content=BLAIR[2].read_bytes()).status_code == 201
    assert [anna("GET", f"/faces/Åsa-Li/{n}").content for n in (0, 1)] == [
        BLAIR[1].read_bytes(), BLAIR[2].read_bytes()
    ]  # fmt: skip
    assert anna("DELETE", "/faces/Åsa-Li").status_code == 204
    assert anna("GET", "/faces").json() == []
    assert list((tmp_path / "faces").iterdir()) == []


def test_someone_without_a_home_folder_types_it_all_in_on_the_page(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    portal, keys, file = FakePortal(), Keys(tmp_path / "keys.sqlite"), tmp_path / "home.json"
    asked, code = portal.transport(), "a-code-that-is-long-enough"
    finished: list[bool] = []

    async def answer(request: httpx.Request) -> httpx.Response:
        if request.url.host == "anna.example":
            return await asked.handle_async_request(request)
        if request.url.host != "geocoding-api.open-meteo.com":
            raise httpx.ConnectError("nobody there")
        places = {"Lund": {"latitude": 55.7, "longitude": 13, "country": "Sweden"}}
        found = places.get(request.url.params["name"])
        return httpx.Response(200, json={"results": [found]} if found else {"generationtime_ms": 0.1})

    made = Setup(HOME, keys, code, file, lambda: finished.append(True), httpx.MockTransport(answer))
    client = TestClient(create_setup(made))
    login = {"url": "anna.example/AptusPortal/Account/Login?x=1", "username": " anna ", "password": "secret"}
    mine = {"address": "Cherry Street 5", "town": "Lund", "name": "Anna", "link": "https://my.example"}

    def ask(path: str, sent: object, given: str = code) -> tuple[int, Any]:
        got = client.post(path, json=sent, headers={"x-door-key": given})
        return got.status_code, got.json()

    assert client.get("/me").json()["key"] == "none"
    assert ask("/setup/doors", login, "a-wrong-one")[1]["key"] == "unknown"
    assert ask("/setup", {**login, **mine, "door": 6}, "a-wrong-one")[0] == 401
    assert portal.logins == 0 and not file.exists()

    assert client.get("/me", headers={"x-door-key": code}).json()["key"] == "setup"
    assert ask("/setup/doors", {**login, "password": "wrong"}) == (
        422,
        {"said": "Wrong username or password."},
    )
    assert portal.logins == 1  # tried once, so nobody gets locked out
    assert ask("/setup/doors", {**login, "url": "nobody.example"})[0] == 502
    assert ask("/setup/doors", login) == (200, [{"door": 6, "name": "Entré Street door"}])
    assert (
        ask("/setup", {**login, **mine, "door": 6, "town": "Nowhere"})[1]["said"] == "I can't find that town."
    )
    assert ask("/setup", {**login, **mine, "door": 6, "name": " "})[0] == 422
    assert not finished and not file.exists() and keys.all() == []

    status, answered = ask("/setup", {**login, **mine, "door": 6})
    assert status == 201 and finished == [True] and portal.opened == 0
    key = keys.find(answered["secret"])
    assert key and key.home and key.ends is None and key.name == "Anna"
    assert file.stat().st_mode & 0o777 == 0o600
    monkeypatch.setenv("DOOR_SETUP", code)
    found = typed(file)
    assert found
    home = found.home(HOME)
    assert (home.address, home.link, home.way) == ("Cherry Street 5", "https://my.example", None)
    assert (home.portal.url, home.portal.door) == ("https://anna.example/AptusPortal", 6)
    monkeypatch.setenv("DOOR_SETUP", "another-code-long-enough")
    assert typed(file) is None  # so it asks again, and every key stays


@pytest.mark.parametrize(
    ("copied", "url"),
    [
        ("https://a.aptustotal.se/AptusPortal", "https://a.aptustotal.se/AptusPortal"),
        (" https://a.se/AptusPortal/Account/Login?ReturnUrl=%2fAptusPortal%2f ", "https://a.se/AptusPortal"),
        ("http://a.se:81/bo/aptusportal/Lock", "http://a.se:81/bo/aptusportal"),
        ("a.se", "https://a.se/AptusPortal"),
        ("https://a.se/", "https://a.se/AptusPortal"),
    ],
)
def test_any_page_of_the_portal_will_do_as_its_address(copied: str, url: str):
    assert portal_url(copied) == url
