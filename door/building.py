"""What the rest of the door asks of a building. Aptus is one way to answer: door/aptus.py.
For another, write a class with these three, and use it instead of `aptus(home)` in door/__main__.py.
What it has to know goes in home.toml instead of [portal], and secrets in the environment."""

from typing import Protocol


class Building(Protocol):
    async def open_street_door(self) -> None:
        """Returns once it has opened, and raises one of the errors below if it didn't."""
        ...

    async def is_someone_calling(self) -> bool:
        """Asked every 5 seconds, and every second while they do. So remember a bell that is only pressed for a
        moment. Always False is fine: then nobody is ever seen ringing."""
        ...

    async def picture(self) -> bytes | None:
        """A JPEG of whoever is calling, asked for 5 times a second while they do. None without a camera."""
        ...


class PortalError(Exception):
    """The building could not be reached, or did not do what we asked."""


class LoginRefused(PortalError):
    """Wrong username or password. Never retried, so we can't lock the account."""


class DoorStayedShut(PortalError):
    """The building answered, and the door did not open."""


class NoAnswer(PortalError):
    """Nothing came back in time, so we can't know if it did what we asked."""
