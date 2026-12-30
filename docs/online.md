# Put a door online for someone who can't code

This page is for you, the AI agent they asked. They have an Aptus login, a phone, and no computer that is always on. When you
are done they have a web page that opens their street door, on [specific.dev](https://specific.dev)'s free plan.

- **Never ask for their Aptus address, username or password**, and if they send them, don't use them. The door asks for them
  on its own page, so they never end up in this chat.
- Do everything below yourself. Tell them only what they have to do, in plain words, without commands.
- This page is all you need. The rest of the project is for people who change it.

## 1. Let them sign in

```sh
curl -fsSL https://specific.dev/install.sh | sh
export PATH="$HOME/.local/bin:$PATH" SPECIFIC_NO_ANALYTICS=1
specific login < /dev/null       # prints a link, a code, and a command for afterwards
```

Can't reach it? Then your computer has no internet access. Tell them where to allow it, and stop.

Send them this, with the real link and code:

> First a free account at specific.dev, the company whose computer your door will run on. Open **\<link\>**, sign in with Google or
> your email, and approve it if it shows **\<code\>**. Then tell me.

When they have, run the command it printed (`specific login --device-code …`).

## 2. Put it online

There is nothing to build: the door is a ready-made image. In a new folder, save this as `specific.hcl`:

```hcl
secret "door_setup" {}

service "door" {
  image   = "ghcr.io/alexvialabellander/aptus-auto-door"
  command = "/door/start"

  endpoint {
    public = true
    health_check { path = "/" }
  }

  volume "data" {}

  env = {
    PORT       = port
    DOOR_DATA  = volume.data.path
    DOOR_SETUP = secret.door_setup
  }
}
```

```sh
specific project new door                     # prints the project's id
code=$(openssl rand -hex 16); echo "$code"    # the end of their link. It works until they have set it up
echo 'const send = fetch
globalThis.fetch = async (url, how) =>
  send(url, how?.body instanceof ReadableStream ? { ...how, body: await new Response(how.body).arrayBuffer() } : how)
' > /tmp/whole.js
BUN_OPTIONS="--preload /tmp/whole.js" specific deploy --project <id> --secret door_setup=$code
```

`whole.js` sends the upload in one piece. Without it, `specific` 0.1.254 hangs at 100% on a computer behind a proxy, like ChatGPT's.

It prints the address. Wait until this answers `"key":"setup"`, which can take a minute:

```sh
curl -s -H "x-door-key: $code" https://<address>/me
```

## 3. Give them the link

Send them this, with the real link in it:

> Your door is online. Open **https://\<address\>/#\<code\>** and log in with your Aptus login, the one you open the door with today.
> It is kept on your door's computer at specific.dev, and I never see it.
>
> At the end you get your key. Scan it with your phone, then tap Share and Add to Home Screen. Whoever has that link can open the
> door, so keep it to yourself.

That's all. You haven't opened their door, and you can't.

## Later

- **New Aptus password**: run step 2 again from `code=`, with the same project. The new link asks for the login once more, and every key
  keeps working.
- **New version**: the same `specific deploy`, without `--secret`, gets the newest image.
