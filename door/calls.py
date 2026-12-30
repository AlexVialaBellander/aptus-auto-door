"""Everyone who rang: when, who it looked like, and a film. It stays on this machine."""

import contextlib
import sqlite3
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

from imageio_ffmpeg import get_ffmpeg_exe

KEPT = 30 * 24 * 3600  # seconds, then a call is deleted
LONGEST = 300  # seconds of film, if the portal never says the call ended
RATE = 5  # pictures a second in the film
JPEG = b"\xff\xd8"
PICTURES_IN = f"-y -v error -f image2pipe -c:v mjpeg -r {RATE} -i -".split()
# Even sizes, and the index in front: phones want both.
EVEN = "scale=trunc(iw/2)*2:trunc(ih/2)*2"
FILM_OUT = f"-vf {EVEN} -c:v libx264 -preset veryfast -pix_fmt yuv420p -movflags +faststart".split()
SCHEMA = """
CREATE TABLE IF NOT EXISTS calls (
    since INTEGER PRIMARY KEY,  -- unix time
    until INTEGER,              -- NULL while they are still calling
    names TEXT NOT NULL,        -- who it looked like, one per line
    let_in INTEGER NOT NULL DEFAULT 0  -- 1: a face opened the door
) STRICT
"""


@dataclass(frozen=True)
class PastCall:
    since: int
    until: int
    names: list[str]
    let_in: bool
    filmed: bool


class Film:
    """The portal gives still pictures, unevenly. The film shows each one until the next."""

    def __init__(self, file: Path) -> None:
        self._file = file
        self._maker: subprocess.Popen[bytes] | None = None  # takes JPEGs, writes what every phone can play
        self._last = b""
        self._start = 0.0
        self._written = 0

    def add(self, picture: bytes, at: float) -> None:
        if not picture.startswith(JPEG):
            return
        if self._maker is None:
            command = [get_ffmpeg_exe(), *PICTURES_IN, *FILM_OUT, str(self._file)]
            self._maker = subprocess.Popen(command, stdin=subprocess.PIPE)  # noqa: S603
            self._start = at
        self._show_last_until(at)
        self._last = picture

    def end(self, at: float) -> None:
        if self._maker is None:
            return
        self._show_last_until(max(at, self._start + 1 / RATE))
        self._maker.communicate()

    def _show_last_until(self, at: float) -> None:
        if self._maker is None or self._maker.stdin is None:
            return
        due = round(min(at - self._start, LONGEST) * RATE)
        with contextlib.suppress(BrokenPipeError):  # a film that broke must not end the call
            for _ in range(due - self._written):
                self._maker.stdin.write(self._last)
        self._written = max(due, self._written)


class Calls:
    def __init__(self, folder: Path) -> None:
        self._folder = folder
        self._folder.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(folder / "calls.sqlite", isolation_level=None, check_same_thread=False)
        self._db.execute(SCHEMA)
        # We stopped in the middle of these, so their films can't be played.
        for (since,) in self._db.execute("SELECT since FROM calls WHERE until IS NULL").fetchall():
            self.film(since).unlink(missing_ok=True)
        self._db.execute("UPDATE calls SET until = since WHERE until IS NULL")
        self.forget_old()

    def film(self, since: int) -> Path:
        return self._folder / f"{since}.mp4"

    def picture(self, since: int) -> Path:
        return self._folder / f"{since}.jpg"

    def started(self, since: int) -> None:
        self.forget_old()
        self._db.execute("INSERT OR REPLACE INTO calls (since, names) VALUES (?, '')", (since,))

    def ended(self, since: int, until: int, names: list[str], let_in: bool = False) -> None:
        self._db.execute(
            "UPDATE calls SET until = ?, names = ?, let_in = ? WHERE since = ?",
            (until, "\n".join(names), let_in, since),
        )

    def all(self) -> list[PastCall]:
        rows = self._db.execute(
            "SELECT since, until, names, let_in FROM calls WHERE until IS NOT NULL ORDER BY since DESC"
        )
        return [
            PastCall(since, until, names.splitlines(), bool(let_in), self.film(since).exists())
            for since, until, names, let_in in rows
        ]

    def forget(self, since: int) -> None:
        self._db.execute("DELETE FROM calls WHERE since = ?", (since,))
        self.film(since).unlink(missing_ok=True)
        self.picture(since).unlink(missing_ok=True)

    def forget_old(self) -> None:
        old = self._db.execute(
            "SELECT since FROM calls WHERE since < ?", (int(time.time()) - KEPT,)
        ).fetchall()
        for (since,) in old:
            self.forget(since)
