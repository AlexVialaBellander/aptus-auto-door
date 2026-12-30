# Your home

Everything about your home is in one folder, `home/`, which git ignores: `home.toml` and `paintings/`.
[example/](../example) is a made-up one that shows it all. Start with a copy: `cp -r example home`.

You need [uv](https://docs.astral.sh/uv/) and Node. Build the page once: `cd web && npm ci && npm run build`. Then see how
it looks, at any time, without touching anything real:

```sh
uv run python -m door pretend               # with the weather in your town right now
uv run python -m door pretend snow-grey     # or this one
```

It prints a key, a link that makes someone ring, and one that changes the weather while it runs.

## 1. The portal and the town

```toml
address = "Cherry Street 5"

[portal]
url = "https://example.aptustotal.se/AptusPortal"
door = 6

[town]
latitude = 57.71
longitude = 11.97
```

`url` is the page where you open the door today, up to and with `AptusPortal`. The town is only for the weather.
This lists the doors your login may open, and opens none of them:

```sh
cp .env.example .env        # and write the portal login in it
set -a; . ./.env; set +a; uv run python -m door doors
```

## 2. The photo

Take one photo of the entrance, on an overcast day. Stand across the street, roughly in front of it, and hold the phone
upright and level, so the walls are upright in the picture. The whole door has to be in it, down to the ground, with
some wall and pavement around. Nobody and nothing in front of the door. Then note three things for step 4: how far from
the wall you stood, how high you held the phone, and how far you were to the side of the door's hinges.

Then write what is in it under `[street]`: `looks` names every thing that must be right, with its colour and material.
What isn't named, the painter may forget. `hall` says what you see through the open door. If there is a tree or a plant
that changes with the seasons, describe it in `[street.tree]`, otherwise delete that part.

## 3. The paintings

```sh
rm home/paintings/*
uv run python -m tools.paint home photo entrance.jpg
```

That makes three tries at a sunny summer day. All others are made from the one you choose, so be picky: compare it with
the photo, thing by thing. Is the handle on the right side? Are there as many windows, as many panes? If something is
wrong, say it more clearly in `looks` and run it again. Rename the best one to `summer-sun.webp`, delete the others, then:

```sh
uv run python -m tools.paint home all
```

It paints the other 20, eight at a time, in about ten minutes: 19 kinds of weather, `doorway` with the door leaf taken
away, and `bare` without the tree. If the entrance moved more than 4 pixels it paints that one again, because the door
would jump when the weather changes. Look at all of them. Delete a bad one and run it again: it only paints what is missing.

Don't need them all? `check` in the next step can't do without `summer-sun`, `winter-night`, `doorway` and, if there is a
tree, `bare`. For the rest the page shows the closest one there is.

The painter is [Codex](https://github.com/openai/codex), with the ChatGPT plan you are signed in to. For another model
that can edit pictures, add `--print`: it prints each prompt with the pictures to send along. Save what comes back under
the same name, 1024 by 1536 pixels.

**Leave out what others shouldn't see.** Names, numbers and signs don't belong in the paintings or in `looks`, and
neither do people.

## 4. Where everything is

The door swings, the snow lands on the ledges and the lamp shines because `home.toml` says where they are: in pixels
from the left and the top of `summer-sun.webp`. Being off by a few is the difference between a door and a sticker, so
measure in a piece of it, blown up and with a ruler along the edges:

```sh
uv run python -m tools.paint home zoom summer-sun 660 1190 740 1270     # left, top, right, bottom. Look at home/zoom.png
```

| | |
| --- | --- |
| `entrance` | left, top, right, bottom of everything that lights up with the door: the door, its frame, the window above, **and the lamp beside it** with some wall around |
| `door` | the part that swings, with the dark gap around it, up to where the frame begins. Four corners **in this order: hinge bottom, hinge top, handle top, handle bottom** |
| `size` | of that part in metres, wide and high |
| `eye` | where you stood with the camera, in metres from the bottom hinge: along the wall towards the handle, up, away from the wall. On the other side of the hinge the first is less than 0 |
| `seconds` | how long your door takes to open, stands open, and takes to close. Time it |
| `glass` | the panes without what holds them, each with its corners, one after the other around it. In the door and beside it |
| `handle` | the line through its middle. It is drawn 6 pixels thick |
| `light` | the small light on the reader that turns green. None there? Leave it out |
| `windows` | left, top, right, bottom of a few, with their frames. Lights go on and off in them for people without a key, so take ones that are dark in `winter-night` |
| `ledges` | lines where snow can lie: from left, top to right, bottom. On a deep one, through its middle |
| `tree.foot`, `tree.top` | where it stands, and how high it reaches. It moves in the wind |
| `tree.ledges` | the same as `ledges`, for what stands around its foot |

```sh
uv run python -m tools.paint home check
```

says what is missing or has moved, makes two small pictures the page needs, and draws your numbers over the painting in
`home/check.png`. Run it again when `winter-night` or `bare` has changed.

Then open the door in `uv run python -m door pretend autumn-sun`. It turns at its hinge, and when it is wide open its
bottom edge runs the same way as the side of the step. If it doesn't, `eye` is wrong: change the first number.

## 5. The way up

For guests: after the door has opened, they see how to get to yours. Leave `[way]` out if they'd find it anyway.

Describe the way in `looks`, from the street door to yours, and how each thing sits to the next. Then:

```sh
uv run python -m tools.paint home way hall.jpg stairs.jpg landing.jpg
```

The photos help, but aren't needed. Choose one of the three, rename it to `way.webp`, and measure in it: `door` are the
corners of your own door in the same order, and every `[[way.steps]]` has the `path` someone walks and how many `seconds` it takes them.

With a lift it takes more: a step without a `path` is the ride, and `[way.lift]` says where the lift is, which buttons it
has and which one to press. `Lift` in [door/home.py](../door/home.py) explains each part. The example has none.

## What it can't do yet

Doors that open inwards, sliding doors, and double doors where both leaves move. The seasons are Nordic, with snow.
