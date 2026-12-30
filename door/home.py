"""One home: its address, its portal, its street and its way up. All of it comes from home/home.toml, and
docs/home.md says how to measure what it asks for."""

import sys
import tomllib
from pathlib import Path
from typing import Annotated, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, ValidationError, model_validator

type Spot = tuple[float, float]  # pixels in a picture, from its left and its top
type Box = tuple[float, float, float, float]  # left, top, right, bottom
type Line = tuple[float, float, float, float]  # from a spot, to a spot
type Leaf = tuple[
    Spot, Spot, Spot, Spot
]  # a door's corners: hinge bottom, hinge top, handle top, handle bottom


class Part(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class PortalLogin(Part):
    url: str
    door: int


class Town(Part):
    latitude: float
    longitude: float


class Tree(Part):
    looks: str  # for the painter
    foot: Spot
    top: float
    ledges: list[Line] = []


class Street(Part):
    """What is where in the paintings of the entrance, which are all 1024 by 1536."""

    looks: str  # for the painter
    hall: str = ""  # for the painter
    entrance: Box  # everything that is lit when the door is
    door: Leaf  # only the part that swings
    size: tuple[float, float] = (0.9, 2.1)  # of that part, in metres
    # Where the painter stood, in metres from the bottom hinge: along the wall towards the handle, up, away
    eye: tuple[float, float, float] = (0.5, 1.6, 8)
    seconds: tuple[float, float, float] = (5, 5, 5)  # it opens, stands open, closes
    glass: list[list[Spot]] = []  # in the door and beside it
    handle: list[Spot] = []
    light: Box | None = None  # turns green when the door unlocks
    windows: list[Box] = []  # rooms where the light goes on and off for people without a key
    ledges: list[Line] = []  # where snow lands
    tree: Tree | None = None


class Step(Part):
    what: str
    how: str
    path: list[Spot] = []  # none: this is the ride in the lift
    seconds: float = 3
    room: Box | None = None  # the part of the picture that is lit meanwhile, all of it if not given


class Lift(Part):
    picture: Box  # the lift by itself, in a corner of the picture that is otherwise empty
    at: Spot  # where its left top corner goes when it is at the street
    rises: float  # pixels, up to your floor
    doors: Leaf  # the ones it opens up there, drawn where they are at the street
    buttons: list[list[str]]  # rows as they sit there, only the ones around the right one
    start: str  # the button of the floor you get in at
    press: str
    panel: Spot  # the middle of the first button
    sign: Spot  # the same button again, at your floor


class Way(Part):
    """From the street door to yours, over paintings/way.webp."""

    looks: str = ""  # for the painter
    floor: str
    door: Leaf
    steps: list[Step]
    lift: Lift | None = None

    @model_validator(mode="after")
    def _makes_sense(self) -> Self:
        rides = [number for number, step in enumerate(self.steps) if not step.path]
        if rides and (self.lift is None or len(rides) > 1 or rides[0] in (0, len(self.steps) - 1)):
            raise ValueError("one step may go without a path: the ride in way.lift, between two walks")
        if self.lift and not (rides and any(self.lift.press in row for row in self.lift.buttons)):
            raise ValueError("way.lift needs a step without a path, and its press among its buttons")
        return self


class Home(Part):
    folder: Path
    address: str  # only ever sent to someone with a key
    link: Annotated[str, AfterValidator(lambda link: link.rstrip("/"))] | None = (
        None  # where phones reach the door
    )
    portal: PortalLogin
    town: Town
    street: Street
    way: Way | None = None

    @property
    def paintings(self) -> Path:
        return self.folder / "paintings"

    @property
    def missing(self) -> list[str]:
        """What the page can't be drawn without."""
        needed = ["winter-night", "doorway", "characters"]
        needed += ["near"] if self.street.tree else []
        needed += ["way"] if self.way else []
        return [name for name in needed if not (self.paintings / f"{name}.webp").exists()]

    def painting(self, wanted: str) -> str:
        """The one that comes closest, for a home that isn't painted in every weather."""
        season, light = wanted.split("-")

        def off(name: str) -> tuple[bool, bool, bool]:
            its_season, its_light = name.split("-")
            return (light == "night") != (its_light == "night"), season != its_season, light != its_light

        return min(sorted(file.stem for file in self.paintings.glob("*-*.webp")), key=off)


def load(folder: Path) -> Home:
    file = folder / "home.toml"
    if not file.exists():
        sys.exit(f"{file} isn't there. Start with the example: cp -r example home")
    try:
        return Home(folder=folder, **tomllib.loads(file.read_text()))
    except (ValidationError, tomllib.TOMLDecodeError) as error:
        sys.exit(f"{file}: {error}")
