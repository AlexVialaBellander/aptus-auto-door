# Door

Setting it up for a home, painting it or hosting it: follow [.claude/skills/set-up-door/SKILL.md](.claude/skills/set-up-door/SKILL.md).

Changing the code:

- `uv run python -m door pretend` is the whole thing with no real door behind it. Use it for every check. `python -m door`
  alone opens a real street door and answers real calls: never start it next to one that runs, and never test on it.
- Before you are done: `uv run python -m pytest`, `uv run ruff check .`, `uv run ruff format --check .`,
  `uv run pyright door tools`, and in `web/`: `npm run lint`, `npm run build`. Then look at the page at phone size.
- Everything about one home belongs in `home/home.toml` and `home/paintings/`. If you are about to write a street, a floor or
  a pixel in the code, it goes there instead. `example/` is the made-up home, which the tests use too.
- Someone without a key learns nothing: no address, no painting, no way up. `/characters.webp` is all they get.
- `web/site/` is the website, built with `npm run site`. It runs this same app in the page, and `pretend.ts` there answers what
  `door/app.py` would. Change one of them and the other has to follow.
- Without a `home/` the service asks for everything on its own page (`door/setup.py`), over the example's street. The ready-made
  image does that for people who can't code, and `docs/online.md` is what their AI agent follows.
- Few words on the page, plain ones. Nothing jumps. Only the button opens the door.
