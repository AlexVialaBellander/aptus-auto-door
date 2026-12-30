"""Everyone and everything that can open the door holds a key: someone who lives here, a guest, Siri."""

import secrets
import sqlite3
import time
from dataclasses import dataclass, field
from pathlib import Path

from .push import Phone

SCHEMA = """
CREATE TABLE IF NOT EXISTS keys (
    id        INTEGER PRIMARY KEY,
    name      TEXT NOT NULL,
    secret    TEXT NOT NULL UNIQUE,  -- the part after # in its link, readable so it can be sent again
    home      INTEGER NOT NULL,      -- 1: lives here, so also lends keys and sees the camera
    ends      INTEGER,               -- unix time, NULL is forever
    way       INTEGER NOT NULL DEFAULT 0  -- 1: also shows the way from the street up to the flat
) STRICT;
CREATE TABLE IF NOT EXISTS uses (
    key INTEGER NOT NULL REFERENCES keys (id),
    at  INTEGER NOT NULL             -- unix time the door opened with it
) STRICT;
CREATE TABLE IF NOT EXISTS phones (  -- that want notifications
    endpoint TEXT PRIMARY KEY,       -- see push.Phone
    key      INTEGER NOT NULL REFERENCES keys (id),
    p256dh   TEXT NOT NULL,
    auth     TEXT NOT NULL
) STRICT;
"""
SHOWN = 100  # how many uses of a key we show


@dataclass(frozen=True)
class Key:
    id: int
    name: str
    home: bool
    ends: int | None
    way: bool
    uses: tuple[int, ...]  # when it opened the door, newest first
    secret: str = field(repr=False)

    @property
    def ended(self) -> bool:
        return self.ends is not None and self.ends <= time.time()

    def outlasts(self, other: "Key") -> bool:
        return other.ends is not None and (self.ends is None or self.ends > other.ends)


class Keys:
    def __init__(self, file: Path) -> None:
        self._db = sqlite3.connect(file, isolation_level=None, check_same_thread=False)
        self._db.executescript(SCHEMA)

    def lend(self, name: str, ends: int | None, home: bool = False, way: bool = False) -> Key:
        made = self._db.execute(
            "INSERT INTO keys (name, secret, home, ends, way) VALUES (?, ?, ?, ?, ?)",
            (name, secrets.token_urlsafe(24), home, ends, way),
        )
        return self._read("WHERE id = ?", made.lastrowid or 0)[0]

    def find(self, secret: str) -> Key | None:
        """Also finds a key that has ended, so its holder can be told so."""
        found = self._read("WHERE secret = ?", secret)
        return found[0] if found else None

    def all(self) -> list[Key]:
        return self._read(
            "WHERE ends IS NULL OR ends > ? ORDER BY home DESC, ends IS NULL, ends, name", int(time.time())
        )

    def take_back(self, key_id: int) -> None:
        self._db.execute("UPDATE keys SET ends = ? WHERE id = ?", (int(time.time()), key_id))

    def show_way(self, key_id: int, way: bool) -> None:
        self._db.execute("UPDATE keys SET way = ? WHERE id = ?", (way, key_id))

    def used(self, key: Key) -> None:
        self._db.execute("INSERT INTO uses (key, at) VALUES (?, ?)", (key.id, int(time.time())))

    def uses_since(self, at: int) -> int:
        return self._db.execute("SELECT count(*) FROM uses WHERE at >= ?", (at,)).fetchone()[0]

    def add_phone(self, key: Key, endpoint: str, p256dh: str, auth: str) -> bool:
        """Answers whether it is a new one. The same phone may come back with another key."""
        known = self._db.execute("DELETE FROM phones WHERE endpoint = ?", (endpoint,)).rowcount
        self._db.execute("INSERT INTO phones VALUES (?, ?, ?, ?)", (endpoint, key.id, p256dh, auth))
        return not known

    def forget_phone(self, endpoint: str) -> None:
        self._db.execute("DELETE FROM phones WHERE endpoint = ?", (endpoint,))

    def phones(self) -> list[tuple[int, Phone]]:
        """Each with the id of its key. Only of people who live here, while their key works."""
        rows = self._db.execute(
            "SELECT keys.id, endpoint, p256dh, auth, secret FROM phones JOIN keys ON keys.id = phones.key "
            "WHERE home = 1 AND (ends IS NULL OR ends > ?)",
            (int(time.time()),),
        )
        return [(key_id, Phone(*phone)) for key_id, *phone in rows]

    def _read(self, which: str, value: str | int) -> list[Key]:
        columns = "id, name, home, ends, way, secret"
        rows = self._db.execute(f"SELECT {columns} FROM keys {which}", (value,)).fetchall()  # noqa: S608
        return [
            Key(id_, name, bool(home), ends, bool(way), self._uses(id_), secret)
            for id_, name, home, ends, way, secret in rows
        ]

    def _uses(self, key_id: int) -> tuple[int, ...]:
        uses = self._db.execute("SELECT at FROM uses WHERE key = ? ORDER BY at DESC LIMIT ?", (key_id, SHOWN))
        return tuple(at for (at,) in uses)
