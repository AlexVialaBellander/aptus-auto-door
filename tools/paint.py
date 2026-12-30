"""Paints a home for every season and light, from one photo of its entrance. See docs/home.md.

python -m tools.paint home photo entrance.jpg    three tries at summer-sun, the painting all others are made from
python -m tools.paint home all                   every season and light, and these two:
    doorway    the entrance at night with the door leaf taken away, so the door can swing open
    bare       the night without the tree, so the tree can move and snow can fall behind it
python -m tools.paint home snow-sun doorway      only these, and what they are made from, if they aren't there yet
python -m tools.paint home way [photo.jpg ...]   three tries at the way up
python -m tools.paint home check                 what is missing or has moved. Makes the two small pictures the page
                                                 needs, and draws home.toml over the paintings, to look at: check.png
python -m tools.paint home zoom summer-sun 480 800 720 960
                                                 that piece (left, top, right, bottom) big and with a ruler: zoom.png

It asks Codex, which paints with the ChatGPT plan it is signed in to. With --print it only prints what to ask, and which
pictures to send along, for any other image model that can edit a picture."""

# pyright: basic
import subprocess
import sys
import tempfile
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from cv2.typing import MatLike

from door.home import Home, load
from door.scene import SCENES

HAND = (
    Path(__file__).parent.parent / "example" / "paintings"
)  # the painter's hand: every home is painted like the example
WIDE, HIGH = 1024, 1536
TINY = (192, 288)  # what people without a key see, in characters
MOVED = 4  # pixels something may move between two paintings. More, and the door would jump with the weather

SEASONS = {
    "spring": "April. {tree} as it is in spring: fresh buds or blossom on thin airy branches, no full leaves yet",
    "summer": "high summer. {tree} with all its green leaves",
    "autumn": "October. {tree} with golden and ochre leaves, thinner than in summer, painted as single dabs. "
    "A few fallen leaves on the ground",
    "winter": "winter without snow. {tree} is bare: thin dark twigs painted with single strokes, no leaves. No snow",
    "snow": "winter with fresh snow. {tree} is bare, with a little snow on its twigs. Soft snow, painted in cream "
    "and dusty blue strokes, on the ground, the sills, the ledges and the balconies",
}
LIGHTS = {
    "sun": "a clear day with low sun from the left. Warm light on the walls, shade in dusty slate blue and warm "
    "grey, soft shadows that fit the tree as it is now",
    "grey": "an overcast, dry day: soft even light, no sun and no shadow patterns on the walls. Calm, but still "
    "clearly painted in patches of different colour, never one flat tone",
    "wet": "a rainy day: soft light, no sun and no shadow patterns on the walls. The ground is wet and dark, with "
    "loose upright strokes reflecting the house and the entrance. Do not paint falling rain",
    "night": "a dark clear evening, the last blue light after sunset. The sun is gone: NO sunlight, NO streaks, NO "
    "leaf shadows on any wall. The walls are dusky, in blue-grey versions of their own colour. The only warm light "
    "comes from the hall behind the glass of the entrance, glowing amber and cream, from the lamp by the door, "
    "which throws a small warm cone downwards, from its light on the ground in front of the door, and from one or "
    "two softly lit windows upstairs",
}
STYLE = """Picture 2 only shows the painter's hand: opaque gouache built from clearly visible separate flat brush \
strokes with crisp dry edges, natural slightly dusty colours. Copy nothing else from it. It must not become a 3D \
render, a filtered photo or smooth digital shading, and no even texture may lie over it."""
KEEP = """Exactly the same camera, crop and position of every single thing in picture 1: {looks}. Nothing may move, \
bend, change size, appear or disappear. No text, no people, no cars, no rain or snow in the air."""
ASK = """Use your built-in image generation tool once, {how}, at the highest quality you can, then copy the result to \
./painting.png in the current directory. Do nothing else, write no other files.

{what}"""
EDIT = "to EDIT picture 1, portrait 1024x1536"
PHOTO = """Picture 1 is a photo. Repaint it from scratch in the hand of picture 2. Picture 1 only says WHAT is there \
and WHERE, picture 2 only says HOW it is painted.

{style}

What it shows: {looks}. Keep the camera and the proportions of the photo. The entrance is the hero: its foot at about \
80 percent of the picture's height, and it is about a quarter of the picture high. If the photo is cropped tighter, \
paint a little more of the same house and street around it. All upright lines are exactly vertical. The top tenth is \
calm, without anything important. Leave out people, cars, bicycles, bins, signs, names, numbers and all text.

Season: {season}.
Light: {light}."""
CHANGE = """Same painting, same painter. {style}

{keep}

Only season and light change.
Season: {season}.
Light: {light}."""
DOORWAY = """Same painting, same painter, same evening light. {style}

{keep}

The ONLY change: the door leaf of the entrance has been taken away completely: its frame, its glass and its handle are \
gone. What is left is a clear open doorway, exactly as wide and tall as that leaf was, with the fixed frame around it. \
Through it you look straight into the warm hall: a floor that starts level with the threshold and runs inwards in \
correct perspective, walls in soft amber light. {hall}"""
BARE = """Same painting, same painter, same evening light. {style}

{keep}

The ONLY change: {tree} has been taken away completely, with its trunk, branches, twigs and whatever stood around its \
foot. Paint the wall, the windows and the ground that were behind it, just like the parts next to them."""
WAY = """A cutaway of the way from the street door of a house up to one flat, like a doll's house seen from above at an \
angle: parallel lines stay parallel, no perspective. The walls towards us and the ceilings are gone, so the whole way \
can be followed in one look, and nothing on it is hidden. Picture 1 only shows the painter's hand and this house's \
colours: opaque gouache built from clearly visible separate flat brush strokes with crisp dry edges, natural slightly \
dusty colours. It must not become a 3D render or smooth digital shading. Any other pictures show what the place looks \
like: trust them over your own idea of a hall.

What it shows, in order: {looks}

Nothing else: no people, no text, no numbers, no signs, no names, no furniture that isn't named, no street and no \
outside of the house. The background around it is one flat colour, #0a0a0a, without a floor or a shadow. It fills the \
picture, with a small margin."""


def made_from(name: str) -> str:
    """Small steps move the least. Straight from sun to night, the streaks of sun stay on the walls."""
    if name in ("doorway", "bare"):
        return "winter-night"
    season, light = name.split("-")
    match light:
        case "wet":
            return f"{season}-grey"
        case "night":
            return "winter-grey" if season == "winter" else "winter-night"
        case _:
            return "summer-sun"


def everything(home: Home) -> list[str]:
    return [*SCENES, "doorway", *(["bare"] if home.street.tree else [])]


def words(home: Home, name: str) -> str:
    street = home.street
    tree = street.tree.looks if street.tree else "Any tree"
    keep = KEEP.format(looks=street.looks)
    match name:
        case "way":
            how, what = (
                "to make a NEW picture, square 1024x1024",
                WAY.format(looks=home.way.looks if home.way else ""),
            )
        case "doorway":
            how, what = EDIT, DOORWAY.format(style=STYLE, keep=keep, hall=street.hall)
        case "bare":
            how, what = EDIT, BARE.format(style=STYLE, keep=keep, tree=tree)
        case _:
            season, light = name.split("-")
            how, what = (
                EDIT,
                (PHOTO if name == "summer-sun" else CHANGE).format(
                    style=STYLE,
                    keep=keep,
                    looks=street.looks,
                    season=SEASONS[season].format(tree=tree),
                    light=LIGHTS[light],
                ),
            )
    return ASK.format(how=how, what=what)


def read(file: Path, how: int = cv2.IMREAD_COLOR) -> MatLike:
    picture = cv2.imread(str(file), how)
    if picture is None:
        sys.exit(f"{file} isn't there, or isn't a picture.")
    return picture


def save(painting: MatLike, file: Path) -> None:
    cv2.imwrite(str(file), painting, [cv2.IMWRITE_WEBP_QUALITY, 88])


def ask(text: str, pictures: list[Path], size: tuple[int, int] = (WIDE, HIGH)) -> MatLike | None:
    with tempfile.TemporaryDirectory() as folder:
        command = ["codex", "exec", "--skip-git-repo-check", "--ephemeral", "-s", "workspace-write"]
        for number, picture in enumerate(pictures, 1):
            sent = Path(folder) / f"picture-{number}.png"  # not every model reads webp
            cv2.imwrite(str(sent), read(picture))
            command += ["-i", str(sent)]
        try:
            subprocess.run(
                [*command, "-"], input=text, text=True, cwd=folder, capture_output=True, timeout=400
            )  # noqa: S603
        except subprocess.TimeoutExpired:
            return None
        painting = cv2.imread(str(Path(folder) / "painting.png"))
        return None if painting is None else cv2.resize(painting, size, interpolation=cv2.INTER_AREA)


def cut_out(picture: MatLike) -> MatLike:
    """See-through where the dark around it is."""
    around = (picture.max(axis=2) < 26).astype(np.uint8)
    _, pieces = cv2.connectedComponents(around, connectivity=4)
    outside = np.isin(pieces, [pieces[spot] for spot in ((0, 0), (0, -1), (-1, 0), (-1, -1)) if around[spot]])
    solid = cv2.GaussianBlur(np.where(outside, 0, 255).astype(np.uint8), (0, 0), 0.7)
    return np.dstack([picture, solid])


def edges(picture: MatLike) -> MatLike:
    grey = cv2.GaussianBlur(cv2.cvtColor(picture, cv2.COLOR_BGR2GRAY), (0, 0), 1.5).astype(np.float32)
    lines = cv2.magnitude(cv2.Sobel(grey, cv2.CV_32F, 1, 0), cv2.Sobel(grey, cv2.CV_32F, 0, 1))
    return np.minimum(lines / (lines.mean() * 3), 1)


def moved(home: Home, before: MatLike, after: MatLike) -> float:
    """How many pixels the entrance is off."""
    left, top, right, bottom = map(int, home.street.entrance)
    room = 24
    look = edges(after)[max(0, top - room) : bottom + room, max(0, left - room) : right + room]
    score = cv2.matchTemplate(look, edges(before)[top:bottom, left:right], cv2.TM_CCOEFF_NORMED)
    x, y = cv2.minMaxLoc(score)[3]
    return float(np.hypot(x - min(room, left), y - min(room, top)))


def tries(text: str, pictures: list[Path], size: tuple[int, int], home: Home, name: str) -> None:
    with ThreadPoolExecutor(3) as painters:
        for number, painting in enumerate(painters.map(lambda _: ask(text, pictures, size), range(3)), 1):
            if painting is not None:
                painting = cut_out(painting) if name == "way" else painting
                save(painting, home.paintings / f"try-{number}.webp")
    print(f"Look at {home.paintings}/try-*.webp. Rename the best one to {name}.webp and delete the others.")


def request(home: Home, name: str) -> tuple[str, list[Path]]:
    base = made_from(name)
    hand = "winter-night" if base == "winter-night" else "summer-sun"
    return words(home, name), [home.paintings / f"{base}.webp", HAND / f"{hand}.webp"]


def not_there(home: Home, names: list[str]) -> list[str]:
    """These and what they are made from, without what is painted already."""
    waiting: list[str] = []
    for name in names:
        while name not in waiting and not (home.paintings / f"{name}.webp").exists():
            waiting.append(name)
            name = made_from(name) if name != "summer-sun" else sys.exit("Start with a photo.")
    return waiting


def paint(home: Home, name: str) -> str:
    text, pictures = request(home, name)
    for _ in range(3):
        painting = ask(text, pictures)
        if painting is not None and (off := moved(home, read(pictures[0]), painting)) <= MOVED:
            save(painting, home.paintings / f"{name}.webp")
            return f"{name}: done, the entrance moved {off:.0f} px"
    return f"{name}: FAILED three times, nothing saved"


def paint_all(home: Home, waiting: list[str]) -> None:
    with ThreadPoolExecutor(8) as painters:
        while waiting:
            ready = [name for name in waiting if made_from(name) not in waiting]
            for said in painters.map(lambda name: paint(home, name), ready):
                print(said, flush=True)
            waiting = [name for name in waiting if name not in ready]


def show(name: str, text: str, pictures: list[Path]) -> None:
    print(f"=== {name}\n{text}\n\nPictures: {', '.join(map(str, pictures))}\n")


def tree_in(home: Home) -> MatLike:
    """White where the tree is: what is gone in `bare`."""
    night, bare = (read(home.paintings / f"{name}.webp") for name in ("winter-night", "bare"))
    gone = cv2.absdiff(night, bare).max(axis=2)
    where = (gone > 26).astype(np.uint8)
    joined = cv2.dilate(where, np.ones((7, 7), np.uint8))
    _, pieces, sizes, _ = cv2.connectedComponentsWithStats(joined)
    biggest = 1 + int(sizes[1:, cv2.CC_STAT_AREA].argmax())  # the rest is the painter's hand
    return np.where(pieces == biggest, cv2.GaussianBlur(where * 255, (0, 0), 0.8), 0).astype(np.uint8)


def readable(picture: MatLike) -> MatLike:
    """Small, with more contrast than the painting, so the characters read."""
    small = cv2.resize(picture, TINY, interpolation=cv2.INTER_AREA)
    light = cv2.cvtColor(small, cv2.COLOR_BGR2LAB)[..., 0]
    even = cv2.createCLAHE(2.2, (6, 9)).apply(light).astype(np.float32)
    sharp = even + 1.1 * (even - cv2.GaussianBlur(even, (0, 0), 1.6))
    wanted = np.clip((sharp - 26) / 176, 0, 1) ** 1.25 * 255
    gain = wanted / np.maximum(
        small.max(axis=2), 1
    )  # one for all three colours, so they stay the painting's own
    return np.clip(small * gain[..., None], 0, 255).astype(np.uint8)


def make_small(home: Home) -> None:
    """near.webp: where the tree is, so snow falls behind it. characters.webp, for people without a key: the house
    without the tree, the tree, and where it is, so it can move in the wind."""
    night = read(home.paintings / "winter-night.webp")
    if home.street.tree is None:
        house, tree, where = night, night, np.zeros((HIGH, WIDE), np.uint8)
    else:
        house, tree = read(home.paintings / "bare.webp"), night
        where = tree_in(home)
        save(where, home.paintings / "near.webp")
    # A twig is thinner than one of these pixels, so it gets thicker and darker.
    thick = cv2.dilate(where, np.ones((5, 5), np.uint8))
    tree = np.where(thick[..., None] > 60, tree * 0.35, tree).astype(np.uint8)
    mask = np.clip(cv2.resize(thick, TINY, interpolation=cv2.INTER_AREA) * 1.3, 0, 255).astype(np.uint8)
    around = cv2.dilate(mask, np.ones((5, 5), np.uint8))[..., None] > 0
    sheet = np.hstack([readable(house), readable(tree) * around, cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)])
    save(sheet, home.paintings / "characters.webp")


type Drawn = tuple[
    Sequence[Sequence[float]], tuple[int, int, int], bool
]  # its spots, its colour, and if it closes


def draw(
    picture: MatLike, lines: list[Drawn], times: int = 1, corner: tuple[int, int] = (0, 0), thick: int = 2
) -> None:
    for spots, color, closed in lines:
        if not len(spots):
            continue
        at = ((np.array(spots, np.float32) - corner) * times).round().astype(np.int32)
        cv2.polylines(picture, [at], closed, color, thick, cv2.LINE_AA)
        if len(spots) == 1:
            cv2.circle(picture, tuple(map(int, at[0])), 9, color, thick)


def check(home: Home) -> None:
    names = everything(home)
    missing = {name for name in names if not (home.paintings / f"{name}.webp").exists()}
    print(
        f"Not painted, so the closest one shows: {', '.join(sorted(missing))}" if missing else "All painted."
    )
    needed = missing & {"summer-sun", "winter-night", "doorway", "bare"}
    if needed:
        sys.exit(f"The page can't do without {', '.join(sorted(needed))}.")
    sun = read(home.paintings / "summer-sun.webp")
    for name in names:
        off = 0 if name in missing else moved(home, sun, read(home.paintings / f"{name}.webp"))
        if off > MOVED:
            print(f"{name}: the entrance is {off:.0f} pixels off. Delete it and paint it again.")
    make_small(home)
    draw(sun, lines_in(home, "summer-sun"))
    sheets = [sun, read(home.paintings / "doorway.webp")]
    if home.street.tree:
        sheets.append(read(home.paintings / "near.webp"))
    if home.way:
        way = read(home.paintings / "way.webp")
        draw(way, lines_in(home, "way"))
        sheets.append(way)
    high = [cv2.resize(sheet, (round(sheet.shape[1] * HIGH / sheet.shape[0]), HIGH)) for sheet in sheets]
    cv2.imwrite(str(home.folder / "check.png"), np.hstack(high))
    print(
        f"Now look at {home.folder}/check.png, from the left: {LEGEND}. Then the doorway, the tree and the way."
    )


def zoom(home: Home, name: str, left: int, top: int, right: int, bottom: int) -> None:
    """A piece of a painting, big, with a ruler along it and the lines as thin as a hair."""
    piece = read(home.paintings / f"{name}.webp")[top:bottom, left:right]
    if not piece.size:
        sys.exit("Left, top, right, bottom, in pixels of the painting.")
    times = max(1, min(12, 1400 // max(piece.shape[:2])))
    big = cv2.resize(piece, None, fx=times, fy=times, interpolation=cv2.INTER_CUBIC)
    draw(big, lines_in(home, name), times, (left, top), thick=1)
    sheet = cv2.copyMakeBorder(big, 30, 0, 50, 0, cv2.BORDER_CONSTANT)
    step = next(step for step in (5, 10, 20, 50, 100) if step * times >= 45)
    for x in range(-(-left // step) * step, right, step):
        at = 50 + (x - left) * times
        cv2.line(sheet, (at, 22), (at, 34), WHITE)
        cv2.putText(sheet, str(x), (at - 14, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.4, WHITE, 1, cv2.LINE_AA)
    for y in range(-(-top // step) * step, bottom, step):
        at = 30 + (y - top) * times
        cv2.line(sheet, (42, at), (54, at), WHITE)
        cv2.putText(sheet, str(y), (6, at + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.4, WHITE, 1, cv2.LINE_AA)
    cv2.imwrite(str(home.folder / "zoom.png"), sheet)
    print(f"{home.folder}/zoom.png is {times} times as big. {LEGEND}.")


RED, GREEN, BLUE, YELLOW, WHITE = (
    (60, 60, 255),
    (90, 220, 90),
    (255, 160, 60),
    (60, 220, 255),
    (255, 255, 255),
)


LEGEND = "the door red with a dot at its bottom hinge, glass green, handle yellow, ledges and tree blue, entrance, light and windows white"


def lines_in(home: Home, name: str) -> list[Drawn]:
    """What home.toml says is where, in the entrance or in the way up."""
    lines: list[Drawn] = []
    if name == "way":
        if home.way:
            lines += [(step.path, BLUE, False) for step in home.way.steps]
            lines.append((home.way.door, RED, True))
        return lines
    street, tree = home.street, home.street.tree
    boxes = [street.entrance, *([street.light] if street.light else []), *street.windows]
    lines += [([(a, b), (c, b), (c, d), (a, d)], WHITE, True) for a, b, c, d in boxes]
    lines += [(pane, GREEN, True) for pane in street.glass]
    lines += [
        ([(a, b), (c, d)], BLUE, False) for a, b, c, d in (*street.ledges, *(tree.ledges if tree else []))
    ]
    lines += [([tree.foot, (tree.foot[0], tree.top)], BLUE, False)] if tree else []
    lines.append((street.handle, YELLOW, False))
    lines.append((street.door, RED, True))
    lines.append(([street.door[0]], RED, False))
    return lines


def main() -> None:  # noqa: C901
    only_print = "--print" in sys.argv
    match [word for word in sys.argv[1:] if word != "--print"]:
        case [folder, *what] if what:
            home = load(Path(folder))
        case _:
            sys.exit(__doc__)
    home.paintings.mkdir(exist_ok=True)
    match what:
        case ["check"]:
            check(home)
        case ["zoom", name, *numbers] if len(numbers) == 4 and all(number.isdigit() for number in numbers):
            zoom(home, name, *map(int, numbers))
        case ["photo", photo]:
            text, pictures = words(home, "summer-sun"), [Path(photo), HAND / "summer-sun.webp"]
            if only_print:
                show("summer-sun", text, pictures)
            else:
                tries(text, pictures, (WIDE, HIGH), home, "summer-sun")
        case ["way", *photos]:
            text, pictures = words(home, "way"), [HAND / "winter-night.webp", *map(Path, photos)]
            if only_print:
                show("way", text, pictures)
            else:
                tries(text, pictures, (1000, 1000), home, "way")
        case names if names == ["all"] or {*names} <= {*everything(home)}:
            waiting = not_there(home, everything(home) if names == ["all"] else names)
            if only_print:
                for name in reversed(waiting):
                    show(name, *request(home, name))
            else:
                paint_all(home, waiting)
        case _:
            sys.exit(__doc__)


if __name__ == "__main__":
    main()
