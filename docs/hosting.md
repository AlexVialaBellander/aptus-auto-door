# Where it runs

On one computer at home that is always on. A Raspberry Pi, an old laptop, a NAS that runs Docker.
Run it once: a second copy would answer the same calls.

## With Docker

```sh
cp .env.example .env        # and write the portal login in it
docker compose run --rm door doors          # which door is yours? Put its number in home/home.toml
docker compose up -d --build
docker compose run --rm door lend Anna      # your own key. Open the link it prints on your phone
```

It starts again by itself after a crash or a power cut. `docker compose logs -f` shows what happens.

- **New version**: `git pull && docker compose up -d --build`
- **Changed `home/`**: `docker compose restart`
- **Keys, faces and calls** are in the volume `door_data`. `docker compose down -v` deletes them.

## On a Raspberry Pi

A Pi 4 or 5 with 2 GB or more, and the 64-bit Raspberry Pi OS (Lite is enough).

```sh
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER               # then log out and in again
git clone <this repo> door && cd door
```

Copy your `home` folder there, for example with `scp -r home pi@raspberrypi.local:door/`, and do the steps above.
You don't need the Pi for painting: do that on your laptop.

It has run on 64-bit ARM Linux, the kind a Pi has, in Docker on a Mac: 280 MB of memory. Nobody has timed it on a
real Pi yet. Under the ⓘ in the app you see how long it takes to recognise a face there.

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
