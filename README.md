# Door

Opens your street door from your phone, shows who is ringing, and lends out keys that run out.
For any building where you open the door on an Aptus web page. It runs on a small computer at home.

| Press, and it opens | See who is ringing | Lend a key |
| :---: | :---: | :---: |
| <img src="docs/pictures/open.webp" width="270" alt="The painted door swings open, then a dotted line shows the way up the stairs"> | <img src="docs/pictures/ring.webp" width="270" alt="Someone rings, the camera shows her, and the door is opened"> | <img src="docs/pictures/keys.webp" width="270" alt="Every key is its own moving pattern of code, shorter the sooner it ends"> |
| Guests also see how to find you | A face it knows gets a name | For two hours, a week or for good |

The house is painted from a photo of your own entrance, and looks the way it does outside right now.

<img src="docs/pictures/weather.webp" alt="The same entrance in spring, summer, autumn, winter and snow, by day, in rain and at night">

| It snows when it snows | It rains when it rains | Without a key |
| :---: | :---: | :---: |
| <img src="docs/pictures/snow.webp" width="270" alt="Snow falling in front of and behind the tree"> | <img src="docs/pictures/rain.webp" width="270" alt="Rain on the wet pavement"> | <img src="docs/pictures/no-key.webp" width="270" alt="The street made of characters, with someone walking by"> |

## Try it

A made-up home, a made-up door, and someone who rings when you ask her to. Only needs Docker.

```sh
cp -r example home
docker compose run --rm --build --service-ports door pretend
```

Open the first link it prints. The others make someone ring and change the weather.

## Make it yours

Open this folder in Claude Code, Codex or another coding agent, and say:

> Set up the door for my home.

Have your portal login, a photo of the entrance and a computer that is always on. It asks for the rest.

Or do it yourself:

1. [Your home](docs/home.md): the settings, the paintings, and where the door is in them
2. [Where it runs](docs/hosting.md): Docker, a Raspberry Pi or a Mac, and an address your phone can reach
3. [On your iPhone](docs/iphone.md): the Home Screen, notifications and Siri

## How it works

```mermaid
flowchart LR
  phone["Your phone, a guest's, Siri"] -- "a key" --> door["Door, at home"]
  door -- "your login: open, who is ringing?" --> portal["The building's Aptus portal"]
  portal --> street["Street door"]
  door -- "what's the weather?" --> weather["open-meteo.com"]
```

A key is a link. It has a name and an end, and taking it back ends it now. Keys that live there also lend keys and see
the camera. Your portal login never leaves the computer at home, and neither do faces, films or keys.

| | |
| --- | --- |
| `door/aptus.py` | the portal: open, is someone ringing, a picture from the camera |
| `door/app.py` | the web service, and the loop that asks the portal every 5 s if someone is ringing |
| `door/keys.py` | the keys, and every time one opened the door |
| `door/calls.py` | everyone who rang, with a film. Deleted after 30 days |
| `door/faces.py` | whose face it is, with two small models that run on the computer itself |
| `door/scene.py` | which painting fits the season, the light and the weather |
| `door/push.py`, `door/siri.py` | notifications, and the Siri shortcut |
| `door/home.py` | everything that is particular to one home, from `home/home.toml` |
| `door/pretend.py` | a portal that isn't real, for trying and testing |
| `tools/paint.py` | paints the home, and checks the measurements |
| `web/` | the page, in React. The door is `src/entry.tsx` and `src/swing.ts`, snow and rain `src/weather.ts`, a key `src/key-signal.tsx`, sound and haptics `src/lib/feel.ts` |

## Good to know

- Nothing here is made or approved by Aptus. It presses the same button on the same page as you do, with your login. It has
  been used in one building so far (Styra 8.8.5), so yours may differ a little: that would be in `door/aptus.py`.
- A face can open the door, if you switch that on for someone. In our tests 1 stranger in 180,000 looked enough like
  someone to get in, but a good photo of them held up to the camera would do. Leave it off if that worries you.
- Everyone who rings is filmed. Check what your building and your country say about that.
- The face models are [YuNet](https://github.com/opencv/opencv_zoo) and
  [LVFace](https://huggingface.co/bytedance-research/LVFace), both MIT.
