# Door

Open your street door from your phone, see who is ringing, and lend out keys that run out.

<p align="center">
<img src="docs/pictures/open.webp" width="32%" alt="The painted door swings open, then a dotted line shows the way up the stairs">
<img src="docs/pictures/ring.webp" width="32%" alt="Someone rings, the camera shows her, and the door is opened">
<img src="docs/pictures/keys.webp" width="32%" alt="Every key is its own moving pattern of code, shorter the sooner it ends">
</p>

It is made for buildings where you can open the street door on an Aptus web page. It runs on a small computer at home, and
does what you would do on that page. Everyone else only needs a link: no app store, no account.

A key is such a link. You give it a name and an end, two hours or a week or never, and send it. The guest presses Open, the
door swings, and then they see the way up to your flat. Take the key back and it stops working at once. People who live there
have a key that never ends, and with it they also see who is ringing, who has been let in, and lend keys to others.

## Try it

You only need Docker. The house is made up, and so is the door, so nothing real opens.

```sh
cp -r example home
docker compose run --rm --build --service-ports door pretend
```

Open the first link it prints. The others make someone ring and change the weather.

## Set it up

Open this folder in Claude Code, Codex or another coding agent, and say:

> Set up the door for my home.

Have your portal login, a photo of the entrance and a computer that is always on. It asks for the rest.

To do it by hand, start with [your home](docs/home.md): the settings and the paintings. Then
[where it runs](docs/hosting.md): Docker, a Raspberry Pi or a Mac, and an address your phone can reach. Last,
[your iPhone](docs/iphone.md): the Home Screen, notifications and Siri.

## Aptus

[Aptus](https://www.assaabloy.com/se/en/solutions/topics/access-control/aptus/aptusportal-styra) is the entry system in many
Swedish apartment buildings. ASSA ABLOY makes it. It is the reader and the entry phone by the street door, and a web page
where residents log in to open it. If there is a button on that page that opens your street door, this should work for you.

We found no official way in for other programs, so this does what your browser does. It logs in with your name and password,
and asks for the same addresses as the page's own buttons:

```mermaid
sequenceDiagram
  participant P as Your phone
  participant D as Door, at home
  participant A as Aptus portal
  participant S as Street door
  P->>D: open, with your key
  D->>A: /Lock/UnlockEntryDoor/6
  A->>S: unlock
  A-->>D: "Dörren är upplåst"
  D-->>P: The door is open
  loop every 5 seconds
    D->>A: /Lock/PollOngingCall
    A-->>D: is someone ringing?
  end
  loop 5 times a second, while someone rings
    D->>A: /Lock/WebCameraImageGrabber
    A-->>D: a picture from the camera
  end
```

It only says that the door is open once the portal has said so. When the portal logs it out, it logs in again. If the
password is wrong it stops and doesn't try again, so your account isn't locked. The login stays on your computer at home.

All of this is in one file, [door/aptus.py](door/aptus.py). Aptus has nothing to do with it and hasn't approved it, and it has
only been used in one building, with version 8.8.5 of the portal. If yours answers a little differently, that file is the
one to change.

## Faces

When someone you know rings, you see their name. For people you choose, the door can also open by itself.

<img src="docs/pictures/face.webp" alt="A face is found, turned upright, made into 512 numbers and compared with a saved photo. These two pictures score 0.48, and 0.32 is enough to open the door">

This happens on your own computer. No picture of anyone is sent anywhere, and there is nothing to train: you add a photo
under Faces, or better a few.

While someone rings, every picture from the camera goes through two small models. The first,
[YuNet](https://github.com/opencv/opencv_zoo), finds the face, and where the eyes, the nose and the corners of the mouth are.
With those the face is turned upright and cut out, 112 by 112 pixels. The second,
[LVFace](https://huggingface.co/bytedance-research/LVFace), makes 512 numbers of it. It has learned to give nearly the same
numbers for two pictures of one person, and quite different ones for two people. Multiply the numbers from the camera with
the ones from a saved photo, add it all up, and you have a score. 1 is the very same picture. Of all the photos you saved, the
best score counts.

Two pictures of 0.22 or more, and you see the name. Three of 0.32 or more, and the door opens, once per ring, if you have
switched that on for them. One picture takes about 20 milliseconds on a MacBook with an M1.

We tested it on a public collection of photos, made as small as a face is on the door camera, with five saved photos per
person. Strangers tried 908,184 times. 8 of them reached 0.32, and 4 of those look like the same face filed under two names. The right person
tried 1,283 times, and wasn't recognised in 0.5% of them. What it can't see is the difference between a person and a good
photo of them held up to the camera. If that worries you, don't let faces open the door.

Everyone who rings is filmed, including people it doesn't know. The films are deleted after 30 days. Check what your building and
your country say about that.

## The paintings

The house on the page is your own, painted from one photo of its entrance. It looks the way it does outside right now. This is
the building we made it for:

<img src="docs/pictures/weather.webp" alt="The same entrance fifteen times: spring, summer, autumn, winter and snow, in sun, on grey days, in rain and at night">

An image model paints them all once, when you set it up. After that they are just pictures in a folder, and the page shows the
one that fits the season, the time of day and the [weather](https://open-meteo.com) where you live.

You start with a photo and a few lines about what is in it, so that nothing is forgotten: "the four tall windows, the iron
balcony, the green door with its brass handle". The model gets both, and an example of how it should be painted. It makes
three tries at a sunny summer day, and you pick the best one.

That is the only one painted from the photo. Each of the others is an earlier painting with one thing changed. First the same
house on a grey winter day. Then that one in the evening. Then that one without the door leaf, so there is something to see
when the door opens.

<img src="docs/pictures/steps.webp" alt="The entrance on a sunny summer day, on a grey winter day, in the evening, and with the door leaf taken away">

Image models like to move things a little, and then the house would jump when the weather changes. So every new painting is
laid over the one it was made from. If the entrance has moved more than 4 pixels, it is painted again. The other
20 take about ten minutes together.

The model only makes still pictures. The page makes the door move. You write down where the corners of the door, its glass and
its handle are, and it cuts the door out there, turns it at the hinge the way you would see it from where the photo was taken,
and shows the painting without the leaf behind it.

<img src="docs/pictures/swing.webp" alt="The measured door, the same door half open, and wide open with the hall behind it">

Snow and rain are drawn on top too, some of it in front of the tree and some behind. Someone without a key gets none of this.
They see a street made of characters, and no address.

<p align="center">
<img src="docs/pictures/snow.webp" width="32%" alt="Snow falling in front of and behind the tree">
<img src="docs/pictures/rain.webp" width="32%" alt="Rain on the wet pavement">
<img src="docs/pictures/no-key.webp" width="32%" alt="The street made of characters, with someone walking by">
</p>

The painter is [Codex](https://github.com/openai/codex) with your ChatGPT plan. Another image model works too: it can print
what to ask, and you save what comes back. [Your home](docs/home.md) goes through it step by step.

## Not Aptus?

Then it is probably still easy. Keys, faces, films, paintings and Siri know nothing about Aptus. They ask the building for three
things: open the door, is someone ringing, and a picture from the camera. The last two can be left out.

Say you have a small network relay, like a Shelly, wired to the button that opens the door on the entry phone in your
hall. Then this is all of it:

```python
import httpx

from door.building import PortalError

PRESS = "http://192.168.1.50/rpc/Switch.Set?id=0&on=true&toggle_after=1"


class Relay:
    async def open_street_door(self) -> None:
        try:
            async with httpx.AsyncClient(timeout=5) as relay:
                answer = await relay.get(PRESS)
                answer.raise_for_status()
        except httpx.HTTPError as error:
            raise PortalError("the relay did not answer") from error

    async def is_someone_calling(self) -> bool:
        return False

    async def picture(self) -> bytes | None:
        return None
```

Use `Relay()` instead of `aptus(home)` in [door/\_\_main\_\_.py](door/__main__.py), and leave `[portal]` in the settings as it
is in the example. If your system can also tell when someone rings and has a camera, fill in the other two, and the films and
the faces work as well. [door/building.py](door/building.py) says what each of them should do.

Or tell your agent: "We don't have Aptus, we have this instead", with a link to how yours works. We have run it against a
pretend relay, not yet on another real door.
