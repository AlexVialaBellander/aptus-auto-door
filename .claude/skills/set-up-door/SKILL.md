---
name: set-up-door
description: Set this up for someone's own home, from nothing to an app on their phone that opens their street door. Use when they want to set up, install, host or paint their own door, or change something about it.
---

# Set up someone's door

They can't code and only want it online? Follow [docs/online.md](../../../docs/online.md) instead of all this.

They have an Aptus door they open on a web page today. In the end it opens from their Home Screen, with their own house
painted on it in every weather. You do the work. They give you a login, a photo and their taste.
No Aptus? Then first write the three functions in `door/building.py` for what they have: "No Aptus? One prompt" in the README.

The guides say how: [docs/home.md](../../../docs/home.md) for the settings and the paintings,
[docs/hosting.md](../../../docs/hosting.md) for where it runs, [docs/iphone.md](../../../docs/iphone.md) for the phone.
Read them first. This is the order, and what goes wrong.

1. **Ask once, for everything**: the address of the page where they open the door, their street address and town, one photo
   of the entrance and where they stood (docs/home.md says how), how wide and high the door is, how many seconds it takes
   to open, stands open and takes to close, whether guests need to be shown the way up, and which computer is always on.
   They write the login in `.env` themselves. Never ask for it in the chat, never print it.
2. **See it run**: build the page, `cp -r example home`, `uv run python -m door pretend`. Show them. This is what they get.
3. **The portal**: fill in `[portal]` and `[town]`, then list the doors. It logs in and lists, and opens nothing.
   If the login fails, stop and say so: several tries can lock their account.
4. **The painting everything is made from**: three tries, look at them yourself next to the photo, and drop those where
   something is missing, added or on the wrong side. Let them choose among the rest. This is the one choice that
   is theirs.
5. **All the others**, then look at every one of them, not only at what the tool says.
6. **Measure** with `tools.paint home zoom`, one corner at a time: a guess from the whole picture is 10 pixels off, and it
   shows. Write the numbers down and zoom again: now your lines are in it, and have to lie on what they mean. Then `check`.
7. **Look at the page**, in a browser at phone size, with `pretend`: the door halfway and wide open, then `autumn-wet`,
   `snow-grey` and `winter-night` with the weather link it prints, someone ringing, and the page without a key.
8. **Host it**, give it an address, lend them the first key, and stay until it is on their Home Screen.

`python -m door` without a word after it and `POST /open` are the real thing. Never open the real door to test something, and never run a second
copy next to one that runs: both would answer the same calls. The first real opening is theirs, standing at the door.

Their photo, their address, their faces and their keys stay in `home/`, `data/` and `.env`, which git ignores. Don't commit
them to a public copy. Painting sends the photo to the image model, so ask first, and use one without people or names.
