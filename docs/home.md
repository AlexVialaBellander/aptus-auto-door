# Your home

Everything about your home is in one folder, `home/`, which git ignores: `home.toml` and `paintings/`.
[example/](../example) is a made-up one that shows it all. Start with a copy: `cp -r example home`.

You can stop after any step and see how it looks. Nothing real is touched: `python -m door pretend` opens a door that
doesn't exist, and `python -m door pretend snow-grey` shows it in that weather.

(`python` is `.venv/bin/python` here, after `uv sync`. The page has to be built once: `cd web && npm ci && npm run build`.)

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

`url` is the page where you open the door today, up to and with `AptusPortal`. With the login in `.env`,
`python -m door doors` lists the doors it may open, and opens none of them. The town is only for the weather.

## 2. The photo

Take one photo of the entrance, on an overcast day. Stand across the street, straight in front of it, and hold the phone
upright and level, so the walls are upright in the picture. The whole door has to be in it, down to the ground, with
some wall and pavement around. Nobody and nothing in front of the door.

Then write what is in it under `[street]`: `looks` names every thing that must be right, with its colour and material.
What isn't named, the painter may forget. `hall` says what you see through the open door. If there is a tree or a plant
that changes with the seasons, describe it in `[street.tree]`, otherwise delete that part.

## 3. The paintings

```sh
rm home/paintings/*
python -m tools.paint home photo entrance.jpg
```

That makes three tries at a sunny summer day. All others are made from the one you choose, so be picky: compare it with
the photo, thing by thing. Is the handle on the right side? Are there as many windows, as many panes? If something is
wrong, say it more clearly in `looks` and run it again. Rename the best one to `summer-sun.webp`, delete the others, then:

```sh
python -m tools.paint home all
```

It paints the other 20, eight at a time, in about ten minutes: 19 kinds of weather, `doorway` with the door leaf taken
away, and `bare` without the tree. If the entrance moved more than 4 pixels it paints that one again, because the door
would jump when the weather changes. Look at all of them. Delete a bad one and run it again: it only paints what is missing.

Don't need them all? The page can't do without `summer-sun`, `winter-night`, `doorway` and `bare`. For the rest it shows
the closest one there is.

The painter is [Codex](https://github.com/openai/codex), with the ChatGPT plan you are signed in to. For another model
that can edit pictures, add `--print`: it prints each prompt with the pictures to send along. Save what comes back under
the same name, 1024 by 1536 pixels.

**Leave out what others shouldn't see.** Names, numbers and signs don't belong in the paintings or in `looks`, and
neither do people.

## 4. Where everything is

The door swings, the snow lands on the ledges and the lamp shines because `home.toml` says where they are: in pixels
from the left and the top of `summer-sun.webp`. Zoom in and measure to the pixel. It is the difference between a door
and a sticker.

| | |
| --- | --- |
| `entrance` | left, top, right, bottom of everything that is lit when the door is: the door, its frame, the window above |
| `door` | the part that swings, without its frame. Four corners **in this order: hinge bottom, hinge top, handle top, handle bottom** |
| `size` | of that part in metres, wide and high |
| `eye` | where you stood with the camera, in metres from the bottom hinge: along the wall towards the handle, up, away from the wall. Beyond the hinge is less than 0 |
| `seconds` | how long your door takes to open, stands open, and takes to close. Time it |
| `glass` | the panes, each with its corners. In the door and around it |
| `handle` | a line along it |
| `light` | the small light on the reader that turns green |
| `windows` | left, top, right, bottom of a few. Lights go on and off in them for people without a key |
| `ledges` | lines where snow can lie: from left, top to right, bottom |
| `tree.foot`, `tree.top` | where it stands, and how high it reaches. It moves in the wind |

```sh
python -m tools.paint home check
```

says what is missing or has moved, and draws your numbers over the paintings in `home/check.png`. Every line has to lie
exactly on what it means. Then open the door in `python -m door pretend autumn-sun`, and watch the leaf turn at its hinge.

## 5. The way up

For guests: after the door has opened, they see how to get to yours. Leave `[way]` out if they'd find it anyway.

Describe the way in `looks`, from the street door to yours, and how each thing sits to the next. Then:

```sh
python -m tools.paint home way hall.jpg stairs.jpg landing.jpg
```

The photos help, but aren't needed. Choose one of the three, rename it to `way.webp`, and measure in it: `door` are the
corners of your own door, and every `[[way.steps]]` has the `path` someone walks and how many `seconds` it takes them.

With a lift it takes more: a step without a `path` is the ride, and `[way.lift]` says where the lift is, which buttons it
has and which one to press. `Lift` in [door/home.py](../door/home.py) explains each part. The example has none.

## What it can't do yet

Doors that open inwards, sliding doors, and double doors where both leaves move. The seasons are Nordic, with snow.
