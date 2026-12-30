# Door

Setting it up for a home, painting it or hosting it: follow [.claude/skills/set-up-door/SKILL.md](.claude/skills/set-up-door/SKILL.md).

Changing the code:

- `python -m door pretend` is the whole thing with nothing real behind it. Use it for every check. `python -m door` opens a
  real street door and answers real calls: never start it next to one that runs, and never test on it.
- Before you are done: `.venv/bin/python -m pytest`, `ruff check .`, `ruff format --check .`, `pyright door tools`, and in
  `web/`: `npm run lint`, `npm run build`. Then look at the page at phone size.
- Everything about one home belongs in `home/home.toml` and `home/paintings/`. If you are about to write a street, a floor or
  a pixel in the code, it goes there instead. `example/` is the made-up home, which the tests use too.
- Someone without a key learns nothing: no address, no painting, no way up. `/characters.webp` is all they get.
- Few words on the page, plain ones. Nothing jumps. Only the button opens the door.
