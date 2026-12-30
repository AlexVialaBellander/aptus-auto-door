# Where it runs

On one computer that is always on. Run it once: a second copy would answer the same calls.

<img src="pictures/places.webp" alt="At least 512 MB of memory, 2 GB of disk and a 64-bit processor, ARM or Intel. It runs on a Raspberry Pi 4 or 5 but not a Zero, a PC or a NAS with Docker, a Mac, for free on specific.dev, or on a server at Hetzner for about 6 euros a month. Not on Vercel, which sleeps between visits, or Cloudflare, which forgets its disk when it sleeps">

- **Memory**: 250 MB when nobody rings, 340 MB while someone does. With 384 MB it works, with 320 MB it dies at the first
  ring. So give it 512 MB. That is for the door alone: a whole computer needs 1 GB, because Linux and Docker want some too. One with
  1 GB had 425 MB left. A Raspberry Pi Zero has 512 MB for everything, which is too little.
- **Disk**: 650 MB for the door, 77 MB for the face model, and a few MB for every call, for 30 days.
- **Processor**: less than 1% of one core, until someone rings. It looks at up to 5 pictures a second then, and on a slow computer
  at fewer. With a quarter of one core of a new Mac it still knew who it was after a second.
- **Internet**: it asks the portal every 5 seconds, and gets the weather.

On a PC or a Mac it knows a face in 0.03 seconds. Nobody has timed it on a real Pi yet. From
[how fast a Pi 4 runs two such models](https://github.com/opencv/opencv_zoo/tree/main/benchmark#raspberry-pi-4b) it should take
about 0.2 seconds there. Under the ⓘ in the app you see how long it takes on yours.

## On a PC or a NAS, with Docker

The door downloads ready-made, for ARM and for Intel and AMD. The quickest way needs nothing else:

```sh
docker run -d --name door --restart unless-stopped -p 127.0.0.1:8460:8460 -v door:/door/data ghcr.io/alexvialabellander/aptus-auto-door
docker logs door
```

Open the link it prints. The page asks for your Aptus login and gives you your key. It shows the made-up house, so for your own, make
[your home](home.md) first, and then in this folder:

```sh
cp .env.example .env        # and write the portal login in it
docker compose run --rm door doors          # which door is yours? Put its number in home/home.toml
docker compose up -d
docker compose run --rm door lend Anna      # your own key. Open the link it prints on your phone
```

It starts again by itself after a crash or a power cut. `docker compose logs -f` shows what happens.

- **New version**: `docker compose pull && docker compose up -d`
- **Changed `home/`**: `docker compose restart`
- **Changed the code**: `docker compose up -d --build`
- **Keys, faces and calls** are in the volume `door_data`. `docker compose down -v` deletes them.

## On a Raspberry Pi

A Pi 4 or 5 with the 64-bit Raspberry Pi OS (Lite is enough). Install Docker on it:

```sh
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER               # then log out and in again
```

It only needs three things from this folder. Make [your home](home.md) on your laptop, then send them over:

```sh
ssh pi@raspberrypi.local mkdir -p door
scp -r compose.yaml .env home pi@raspberrypi.local:door/
```

Then do [the steps with Docker](#on-a-pc-or-a-nas-with-docker) on the Pi, in `door`, and give it [an address](#an-address-your-phone-can-reach).

## On a Mac

Make [your home](home.md) first. Only a Mac can make the Siri shortcut for you, and only without Docker. You need [uv](https://docs.astral.sh/uv/) and Node.

```sh
uv sync --no-dev
(cd web && npm ci && npm run build)
set -a; . ./.env; set +a
.venv/bin/python -m door
```

To keep it running, save this as `~/Library/LaunchAgents/door.plist` with your own path in it, then
`launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/door.plist`. It starts when you log in.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>door</string>
  <key>WorkingDirectory</key><string>/Users/you/door</string>
  <key>ProgramArguments</key><array>
    <string>/bin/sh</string><string>-c</string>
    <string>set -a; . ./.env; exec caffeinate -s .venv/bin/python -m door</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>/Users/you/door/data/door.log</string>
</dict></plist>
```

## On specific.dev

[specific.dev](https://specific.dev) needs no computer of yours, and the free plan is enough. An AI agent can do all of it for you with
[this page](online.md), which starts with the made-up house.

For your own house it takes two small files, [Dockerfile](../example/Dockerfile) and [specific.hcl](../example/specific.hcl).
Make [your home](home.md) first, copy the two files into it and send it off:

```sh
curl -fsSL https://specific.dev/install.sh | sh
cp example/Dockerfile example/specific.hcl home/
cd home && git init         # or it sends nothing, because the door's own git ignores home/
specific deploy             # asks for the portal login, and prints your address
```

Put that address in `home.toml` as `link`, and deploy again. For your own key, open the service in their dashboard and run this
under Jobs: `/door/start lend Anna`. Under Scaling, never allow more than one copy.

The door with the made-up house ran there on 30 December 2026, with a pretend portal: setting it up, opening the door and a new
version. The two files for your own house we only ran on our own computer, with as little memory as the free plan has.

Your portal login, the faces and the films are then on their computer, in another country. Nobody has tried if the portal
answers one abroad.

## On Fly, Render or Railway

[Fly](https://fly.io/docs/volumes/overview/), [Render](https://render.com/docs/disks) and
[Railway](https://docs.railway.com/reference/volumes) take the same Dockerfile. Give it one copy that never stops, 512 MB, a disk, and
the path of that disk in `DOOR_DATA`.

## On a server at Hetzner

The smallest [cloud server](https://www.hetzner.com/cloud) is enough, about €6 a month. Make [your home](home.md) on your laptop, then send it over:

```sh
ssh root@your-server "curl -fsSL https://get.docker.com | sh && mkdir -p door"
scp -r compose.yaml .env home root@your-server:door/
```

Then do [the steps with Docker](#on-a-pc-or-a-nas-with-docker) there, in `door`, and give it [an address](#an-address-your-phone-can-reach).
Any other rented server works the same way.

Your portal login, the faces and the films are then on their computer, in another country. Nobody has tried if the portal
answers one abroad.

## Not on Vercel or Cloudflare

**Vercel** has no program that keeps running. A function there runs for [minutes at most](https://vercel.com/docs/functions/configuring-functions/duration), and
the door asks every 5 seconds if someone rings.

**Cloudflare** has containers, but
[their disk is new after every sleep](https://developers.cloudflare.com/containers/platform-details/), so your keys would be gone. It
would need another place for keys, faces and films.

## An address your phone can reach

The service only listens on its own computer. Something has to give it an `https` address, because phones show
notifications for nothing else. The simplest is [Tailscale Funnel](https://tailscale.com/kb/1223/funnel): free, and
nothing has to be opened in your router.

```sh
curl -fsSL https://tailscale.com/install.sh | sh        # on a Mac: brew install tailscale
sudo tailscale up
sudo tailscale funnel --bg 8460
```

The first time it gives you a link to switch Funnel on. Then it prints your address and keeps it after a restart.
Put it in `home/home.toml`, and restart the door:

```toml
link = "https://door.example.ts.net"
```

Only want it at home and on your own devices? `tailscale serve --bg 8460` does the same, but only for phones with
Tailscale on them. Guests can't use their keys then. Have a domain and a proxy already? Point it at port 8460.

Anyone can open the address. Without a key they see a street made of characters: no address, no camera, no door.
