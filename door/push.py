"""Notifications to our phones, also when the page is closed. Each is locked here for one phone.
Apple and Google only pass it on, they can't read it."""

import json
import os
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode
from dataclasses import dataclass
from pathlib import Path
from typing import cast
from urllib.parse import urlsplit

import http_ece
import httpx
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from py_vapid import Vapid02

# Apple wants an address to write to about a sender that misbehaves. It turns down ones that can't exist.
CONTACT = "mailto:door@example.com"


@dataclass(frozen=True)
class Phone:
    endpoint: str  # where Apple or Google takes notifications for it
    p256dh: str  # its public key
    auth: str
    secret: str  # the key it holds, so a tap opens the page with it


class PhoneGone(Exception):
    """It switched notifications off, or deleted the page."""


class NotSent(Exception):
    """Apple or Google didn't take it."""


class Push:
    def __init__(self, file: Path) -> None:
        """The file is how phones know it is us. If it is lost, everyone has to switch this on again."""
        if not file.exists():
            made = Vapid02()
            made.generate_keys()
            with os.fdopen(os.open(file, os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600), "wb") as new:
                new.write(cast(bytes, made.private_pem()))
        self._vapid = Vapid02.from_file(str(file))
        self.http = httpx.AsyncClient(timeout=10)

    @property
    def public_key(self) -> str:
        key = cast(ec.EllipticCurvePublicKey, self._vapid.public_key)
        return _text(key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint))

    async def send(self, phone: Phone, title: str, body: str, tag: str, lasts: int) -> None:
        """`lasts` is how many seconds it still matters, if the phone is off right now."""
        words = json.dumps({"title": title, "body": body, "tag": tag, "url": f"/#{phone.secret}"})
        locked = cast(
            bytes,
            http_ece.encrypt(
                words.encode(),
                private_key=ec.generate_private_key(ec.SECP256R1()),
                dh=_bytes(phone.p256dh),
                auth_secret=_bytes(phone.auth),
            ),
        )
        to = urlsplit(phone.endpoint)
        claims = {"sub": CONTACT, "aud": f"{to.scheme}://{to.netloc}", "exp": int(time.time()) + 12 * 3600}
        signed = self._vapid.sign(claims)
        headers = {**signed, "Content-Encoding": "aes128gcm", "TTL": str(lasts), "Urgency": "high"}
        try:
            answer = await self.http.post(phone.endpoint, content=locked, headers=headers)
        except httpx.HTTPError as error:
            raise NotSent(type(error).__name__) from error
        if answer.status_code in (404, 410):
            raise PhoneGone
        if not answer.is_success:
            raise NotSent(f"{answer.status_code} {answer.text[:200]}")


def _bytes(text: str) -> bytes:
    return urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _text(data: bytes) -> str:
    return urlsafe_b64encode(data).decode().rstrip("=")
