# Where it runs

On one computer that is always on. Run it once: a second copy would answer the same calls.

<img src="pictures/places.webp" alt="At least 1 GB of memory, 2 GB of disk and a 64-bit processor, ARM or Intel. A Raspberry Pi 5 knows a face in 0.1 seconds and draws 3 watts, a Pi 4 in 0.2. A PC or a Mac needs 0.03 seconds, and only a Mac makes the Siri shortcut. On specific.dev it takes 0.4 seconds, on a rented server 0.05. Vercel and Cloudflare sleep and forget, and a Raspberry Pi Zero has too little memory">

- **Memory**: 250 MB when nobody rings, 340 MB while someone does. With 384 MB it works, with 320 MB it dies at the first
  ring. A Linux computer with 1 GB had 425 MB left, with Docker and everything else running.
- **Disk**: 650 MB for the door, 77 MB for the face model, and a few MB for every call, for 30 days.
- **Processor**: less than 1% of one core, until someone rings. It looks at up to 5 pictures a second then, and on a slow computer
  at fewer. With a quarter of one core of a new Mac it still knew who it was after a second.
- **Internet**: it asks the portal every 5 seconds, and gets the weather.

The times for a PC and a Mac are measured. Nobody has timed it on a real Pi yet: the Pi 4 is worked out from
[how fast it runs two such models](https://github.com/opencv/opencv_zoo/tree/main/benchmark#raspberry-pi-4b), and
[a Pi 5 is about twice as fast](https://www.raspberrypi.com/news/benchmarking-raspberry-pi-5/). specific.dev is
measured with as much as its free plan gives, 512 MB and a quarter of a core, but on a Mac. The rented server is a guess for one
with two cores. Under the ⓘ in the app you see how long it takes on yours.

## With Docker

It downloads ready-made, for ARM and for Intel and AMD.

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

It only needs three things from this folder. Do the painting on your laptop, then send them over:

```sh
ssh pi@raspberrypi.local mkdir -p door
scp -r compose.yaml .env home pi@raspberrypi.local:door/
```

Then do the steps above on the Pi, in `door`. A rented server works the same way.

## Without a computer of your own

Then your portal login, the faces and the films are on someone else's computer, and the portal has to answer one abroad. Nobody
has tried that yet.

[specific.dev](https://specific.dev) runs it from two small files, [Dockerfile](../example/Dockerfile) and
[specific.hcl](../example/specific.hcl). Copy them to your `home` folder and send it off:

```sh
cp example/Dockerfile example/specific.hcl home/
cd home && git init         # or it sends nothing, because the door's own git ignores home/
specific deploy             # asks for the portal login, and prints your address
```

Put that address in `home.toml` as `link`, and deploy again. For your own key, open the service in their dashboard and run this
under Jobs: `/door/.venv/bin/python -m door lend Anna`. Under Scaling, never allow more than one copy. The free plan is as big as
what we tested, but we don't know if it includes the disk. If it doesn't, that is Pro, $25 a month.

We ran it with the same files, the same memory and a disk like theirs, and their own tool accepts them. We haven't deployed it there yet.

[Fly](https://fly.io/docs/volumes/overview/), [Render](https://render.com/docs/disks) and
[Railway](https://docs.railway.com/reference/volumes) take the same Dockerfile. Give it one copy that never stops, 512 MB, a disk, and
the path of that disk in `DOOR_DATA`.

**Vercel can't**: a function there runs for [minutes at most](https://vercel.com/docs/functions/configuring-functions/duration), and
the door asks every 5 seconds if someone rings. **Cloudflare** has containers, but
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

## On a Mac, without Docker

Only a Mac can make the Siri shortcut for you, and only without Docker. You need [uv](https://docs.astral.sh/uv/) and Node.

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
