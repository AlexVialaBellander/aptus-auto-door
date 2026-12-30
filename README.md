# Aptus Auto Door

Open your street door from your phone, see who is ringing, and lend out keys that run out.

<p align="center">
<img src="docs/pictures/open.webp" width="32%" alt="The painted door swings open, then a dotted line shows the way up with the lift">
<img src="docs/pictures/ring.webp" width="32%" alt="Someone rings, the live picture from the door camera shows her, and the door is opened">
<img src="docs/pictures/keys.webp" width="32%" alt="Every key is its own moving pattern of code, shorter the sooner it ends">
</p>

- **Open the door** with one tap, or by asking Siri
- **Lend a key** for an hour, a week or for good, and take it back when you like
- **Show guests the way up**, from the street to your own door
- **See who is ringing**, live from the door camera, wherever you are
- **Know their faces**, and let the ones you choose in by themselves
- **Look back** at everyone who rang, and every time a key was used
- **Your own house** on the screen, painted, in the weather it has right now

It is made for buildings where you can open the street door on an Aptus web page. It runs on a small computer at home, and
does what you would do on that page. Everyone else only needs a link: no app store, no account.

## Your door

Tap Open, and the door on the page does what yours does. It unlocks, swings out, stands open and closes again, and the button
counts down how long you have to go in. Then it shows the way up, until you're there.

<p align="center">
<img src="docs/pictures/way.webp" width="32%" alt="The way up, walked by a blue dot: into the lift, press 1, second door on the left">
<img src="docs/pictures/siri.webp" width="32%" alt="Hey Siri, unlock the door. The door is open.">
<img src="docs/pictures/info.webp" width="32%" alt="This door: opened, rang, milliseconds a face, and what it is built from">
</p>

Hands full? Siri gives you a shortcut with your key in it, and then you just ask. Behind the ⓘ is how often the door opened,
how often someone rang, and what all of this is made of.

## Keys

A key is a link with a name and an end. Someone is on their way with a pizza? Press + under Keys, write who it is for, drag to
one hour, and switch on "Shows the way up". Then send the link however you like. For a longer stay, drag further or pick a day.

<p align="center">
<img src="docs/pictures/lend.webp" width="32%" alt="A key for the pizza: a name, dragged to one hour, the way up switched on, made and sent">
<img src="docs/pictures/courier.webp" width="32%" alt="The courier opens the link, presses Open, the door swings, and the way up to the flat shows">
<img src="docs/pictures/key.webp" width="32%" alt="Elsa's key: when it was used, the way up switched on afterwards, and Take it back, which asks once more">
</p>

In the middle is what the courier gets: one button, and once the door is open, the way to yours. They never see your camera or
your other keys. On the right is a key you lent before. Tap it to see when it was used, to switch the way up on or off, to send it
again, or to take it back. Then it stops working at once.

People who live with you get a key that says "Lives here". It never has to end, and with it they see who is ringing and can lend
out keys themselves.

## Who is ringing

When someone rings, you see them live, wherever you are. For people it should know, press + under Faces, write their name and add
one clear photo from the front. More photos make it surer. From then on their name shows when they ring, and if you switch on
"Auto-open" for them, the door opens by itself.

<p align="center">
<img src="docs/pictures/let-in.webp" width="32%" alt="Maja rings, is recognised on the live camera and let in">
<img src="docs/pictures/add-face.webp" width="32%" alt="Oskar is added under Faces with a name and a photo, and may open the door by himself">
<img src="docs/pictures/calls.webp" width="32%" alt="Everyone who rang under Calls, and the film of a courier">
</p>

Everyone who rang is under Calls, also those it doesn't know, each with a film. The bell there sends a notification to your phone
when someone rings or a key is used.

## Try it

You only need Docker. The house is made up, and so is the door, so nothing real opens.

```sh
docker run --rm -p 8460:8460 ghcr.io/alexvialabellander/aptus-auto-door pretend
```

Open the first link it prints. The others make Maja ring, who it already knows, and change the weather. None of
the people in these pictures exist either, an image model made them.

## Set it up

Open this folder in Claude Code, Codex or another coding agent, and say:

> Set up the door for my home.

Have your portal login, a photo of the entrance and a computer that is always on. It asks for the rest.

No computer, and you can't code? ChatGPT can put it online for you, for free if you have Plus. Switch it to Codex at the top left, and
paste this prompt. Your portal login stays out of the chat: the door asks for it on its own page. It looks like the made-up house then,
until someone paints yours.

```text
Put my street door online with https://github.com/AlexVialaBellander/aptus-auto-door. Follow docs/online.md in it. I can't code, so do everything yourself and tell me in plain words what I have to do.
```

<a href="docs/hosting.md"><img src="docs/pictures/places.webp" alt="At least 512 MB of memory, 2 GB of disk and a 64-bit processor, ARM or Intel. It runs on a Raspberry Pi 4 or 5 but not a Zero, a PC or a NAS with Docker, a Mac, for free on specific.dev, or on a server at Hetzner for about 6 euros a month. Not on Vercel, which sleeps between visits, or Cloudflare, which forgets its disk when it sleeps"></a>

To do it by hand, start with [your home](docs/home.md): the settings and the paintings. Then
[where it runs](docs/hosting.md): Docker, a Raspberry Pi, a Mac or specific.dev, and an address your phone can reach. Last,
[your iPhone](docs/iphone.md): the Home Screen, notifications and Siri.

## How it talks to Aptus

[Aptus](https://www.assaabloy.com/se/en/solutions/topics/access-control/aptus/aptusportal-styra) is the entry system in many
Swedish apartment buildings. ASSA ABLOY makes it. It is the reader and the entry phone by the street door, and a web page
where residents log in to open it. If there is a button on that page that opens your street door, this should work for you.

We found no official way in for other programs, so this does what your browser does. It logs in with your name and password,
and asks for the same addresses as the page's own buttons:

<img src="docs/pictures/aptus.webp" alt="Your phone asks the door at home to open. It asks the Aptus portal for /Lock/UnlockEntryDoor/6, which unlocks the street door and answers Dörren är upplåst. Every 5 seconds it asks /Lock/PollOngingCall if someone is ringing, and while they ring it fetches /Lock/WebCameraImageGrabber 5 times a second">

It only says that the door is open once the portal has said so. When the portal logs it out, it logs in again. If the
password is wrong it stops and doesn't try again, so your account isn't locked. The login stays on your computer at home.

All of this is in one file, [door/aptus.py](door/aptus.py). Aptus has nothing to do with it and hasn't approved it, and it has
only been used in one building, with version 8.8.5 of the portal. If yours answers a little differently, that file is the
one to change.

## How it knows a face

<img src="docs/pictures/face.webp" alt="A face is found, turned upright, made into 512 numbers and compared with a saved photo. These two pictures score 0.87, and 0.32 is enough to open the door">

This happens on your own computer, with two small models and no graphics card. No picture of anyone is sent anywhere, and there
is nothing to train.

<img src="docs/pictures/specs.webp" alt="YuNet finds the face: 6 ms, 0.2 MB. LVFace-T tells whose it is: 16 ms, 77 MB. It looks at 5 pictures a second, only while someone rings. It takes less than 1% of one core when nobody rings, 63% of one core while someone rings, and 285 MB of memory for the whole service">

That is on a MacBook Pro with an M1 Pro, which has 8 cores, with pictures as big as ours, 576 by 704 pixels. With unpacking the
picture it is 25 milliseconds from the camera to a name. The memory is for the whole service. Nobody has timed it on a Raspberry Pi yet.

While someone rings, every picture goes through both models. The first, [YuNet](https://github.com/opencv/opencv_zoo), finds the
face, and where the eyes, the nose and the corners of the mouth are. With those the face is turned upright and cut out, 112 by 112
pixels. The second, [LVFace](https://huggingface.co/bytedance-research/LVFace) in its smallest size, makes 512 numbers of it. It
has learned to give nearly the same numbers for two pictures of one person, and quite different ones for two people. Multiply the
numbers from the camera with the ones from a saved photo, add it all up, and you have a score. 1 is the very same picture. Of all
the photos you saved, the best score counts. The two pictures above score high because an image model made both. Real people at
our door get less.

Two pictures of 0.22 or more, and you see the name. Three of 0.32 or more, and the door opens, once per ring, if you have
switched that on for them.

We tested it on a public collection of photos, made as small as a face is on the door camera, with five saved photos per
person. Strangers tried 908,184 times. 8 of them reached 0.32, and 4 of those look like the same face filed under two names. The right person
tried 1,283 times, and wasn't recognised in 0.5% of them. What it can't see is the difference between a person and a good
photo of them held up to the camera. If that worries you, don't let faces open the door.

The films of everyone who rang are deleted after 30 days. Check what your building and your country say about filming there.

## How your house is painted

The house on the page is your own, painted from one photo of its entrance. It looks the way it does outside right now. All the
pictures here are of the building we made it for:

<img src="docs/pictures/weather.webp" alt="The same entrance fifteen times: spring, summer, autumn, winter and snow, in sun, on grey days, in rain and at night">

**You need a coding agent for this**, and an image model it can use. The simplest is
[Codex](https://github.com/openai/codex) with a ChatGPT plan, because it has both. With another agent, like Claude Code, you also
need Codex installed and signed in: the agent does the work and asks Codex for each painting. Open this folder in it, and give it:

- one photo of the entrance, taken from across the street
- where you stood, how wide and high the door is, and how many seconds it takes to open and close
- a few photos from the street door to yours, if guests should see the way up

Then say "Paint my home". It writes down everything in the photo, so that nothing is forgotten: "every window, the balconies, the
entrance and its handle". The image model gets the photo, those words and an example of how it should be painted,
and makes three tries at a sunny summer day. You pick the best one, and that is all it needs you for.

<img src="docs/pictures/steps.webp" alt="The entrance on a sunny summer day, on a grey winter day, in the evening, and with the door leaf taken away">

The sunny one is the only one painted from the photo. Each of the others is an earlier painting with one thing changed. The agent
has them all made, 20 in about ten minutes, throws away those where the house has moved, and looks at the rest. After that they
are just pictures in a folder, and the page shows the one that fits the season, the time of day and the
[weather](https://open-meteo.com) where you live. No image model runs when you use the app.

The model only makes still pictures. The page makes the door move. The agent measures where the corners of the door, its glass and its
handle are, and the page cuts the door out there, turns it at the hinge the way you would see it from where the photo was taken, and
shows the painting without the leaf behind it.

<img src="docs/pictures/swing.webp" alt="The measured door, the same door half open, and wide open with the hall behind it">

Snow and rain are drawn on top too, some of it in front of the tree and some behind. Someone without a key gets none of this.
They see a street made of characters, and no address.

<p align="center">
<img src="docs/pictures/snow.webp" width="32%" alt="Snow falling in front of and behind the tree">
<img src="docs/pictures/rain.webp" width="32%" alt="Rain on the wet pavement">
<img src="docs/pictures/no-key.webp" width="32%" alt="The street made of characters, in the dark">
</p>

How does the page know what is behind the tree? Another small model guessed how near everything in the painting is, and we cut the
tree out of that:

<img src="docs/pictures/depth.webp" alt="The painting, a picture of how near everything in it is, and only the tree cut out of that">

That, and how the snow gets its distance, how the door finds its perspective and how the way up was built, is in
[How the paintings work](docs/paintings.md). To make your own by hand, go through [your home](docs/home.md) step by step.

## Whose work is in it

All that we made is under the [MIT licence](LICENSE): use it and change it as you like. These are the exceptions:

- **The model that knows faces**, LVFace-T. Its [makers](https://huggingface.co/bytedance-research/LVFace) share the code freely, but the
  model itself only for non-commercial research. So it isn't in here: your door gets it from them the first time it starts, and whether that is
  fine for your door is up to you.
- **The weather**, from [Open-Meteo](https://open-meteo.com), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Free as long as
  you don't earn money with it.
- **The grey icon** in `door/no_picture.png` is from the Aptus portal. Only the pretend door shows it.

[YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet), which finds the faces, is under the MIT licence. So is
[uisfx](https://uisfx.com), and it makes every sound on the spot, so there are no recordings. The licences of all that is built into the
page come with it, in `assets/licences.txt`. The films are made with [ffmpeg](https://ffmpeg.org) (GPL), as [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) ships it. It is in the ready-made image, not in this repo.
The logos belong to their companies, most of them drawn by [Simple Icons](https://simpleicons.org).
OpenAI's image model made the paintings and all the people. None of them exist.

## No Aptus? One prompt

Only one small file knows about Aptus. The rest, so keys, faces, films, paintings and Siri, asks for three things: open the door, is
someone ringing, and a picture from the camera. The last two can be left out. So a coding agent can probably make all of this work
with another entry system, a smart lock or something in your Home Assistant, from one prompt. Open the folder in one and paste:

```text
Make this work with [Home Assistant, a Nuki lock, a Shelly relay, ...] instead of Aptus.
Its API is described here: [link]
Write what door/building.py asks for in a file of its own, use it instead of aptus(home) in
door/__main__.py, take its login from the environment, and test it against a pretend one.
Never open the real door without asking me.
```

We tried that on 30 December 2026 with a pretend Home Assistant. Claude Code needed 5 minutes, and then the lock opened, the bell rang,
and a face was let in. Nobody has tried it with a real one yet.

This is how little it has to write, for a Shelly relay wired to the button on the entry phone in your hall:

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

We have run that one against a pretend relay, not yet on another real door.
