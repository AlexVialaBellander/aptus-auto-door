# Put a door online for someone who can't code

This page is for you, the AI agent they asked. They have an Aptus login, a phone, and no computer that is always on. When you
are done they have a web page that opens their street door, on [specific.dev](https://specific.dev)'s free plan.

- **Never ask for their Aptus address, username or password**, and if they send them, don't use them. The door asks for them
  on its own page, so they never end up in this chat.
- Do everything below yourself. Tell them only what they have to do, in plain words, without commands.

## 1. Get the tool

```sh
curl -fsSL https://specific.dev/install.sh | sh
export PATH="$HOME/.local/bin:$PATH" SPECIFIC_NO_ANALYTICS=1
specific --version
```

Can't reach it? Then your computer has no internet access. Tell them where to allow it, and stop.

## 2. Say what to run

In a new folder, save this as `specific.hcl`. There is nothing to build: the door is a ready-made image.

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

## 3. Put it online

`login --agent` makes an account that nobody owns yet. It lasts 48 hours, and step 5 makes it theirs.

```sh
specific login --agent
specific project new door                     # prints the project's id
code=$(openssl rand -hex 16); echo "$code"    # the end of their link. It works until they have set it up
specific deploy --project <id> --secret door_setup=$code
```

It prints the address. Wait until this answers `"key":"setup"`, which can take a minute:

```sh
curl -s -H "x-door-key: $code" https://<address>/me
```

## 4. Give them the link

Send them this, with the real link in it:

> Your door is online. Two things left:
>
> 1. Open **https://\<address\>/#\<code\>** and log in with your Aptus login. It's the one you open the door with today. At the end
>    you get your key: scan it with your phone, then tap Share and Add to Home Screen.
> 2. Tell me your email address, so the door becomes yours. Otherwise it disappears after 48 hours.

## 5. Make it theirs

```sh
specific claim --email <their email>          # prints a link
```

Send them the link. They sign in there and get a short code. When they have sent it to you:

```sh
specific claim --code <the code>
```

Now it is theirs, for free, at [dashboard.specific.dev](https://dashboard.specific.dev).

## Later

- **New Aptus password**: run step 3 again from `code=`, with the same project. The new link asks for the login once more, and every key
  keeps working.
- **New version**: `specific deploy --project <id>` gets the newest image.
