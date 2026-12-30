# Door on your iPhone

Your key is a link. Open it in Safari and put it on your Home Screen, then it is an app.

In Safari, press the three dots at the bottom, then Share, then View More.

<p align="center">
<img src="pictures/iphone-1.webp" width="32%" alt="Step 1">
<img src="pictures/iphone-2.webp" width="32%" alt="Step 2">
<img src="pictures/iphone-3.webp" width="32%" alt="Step 3">
</p>

There you press Add to Home Screen, then Add, and Door is on your Home Screen.

<p align="center">
<img src="pictures/iphone-4.webp" width="32%" alt="Step 4">
<img src="pictures/iphone-5.webp" width="32%" alt="Step 5">
<img src="pictures/iphone-6.webp" width="32%" alt="Step 6">
</p>

These are from iOS 26. On older ones the share button (a square with an arrow) is in the bar itself, and Add to Home
Screen is further down in its list.

Add it from your own link, not from someone else's: the key in the link is what opens the door. Whoever has the link has
the key, so don't post it anywhere. Lost a phone? Someone who lives there takes the key back under Keys, and it stops
working at once.

## When someone rings

Only from the app on the Home Screen, not from Safari, and only if you live there.

In the app, open Calls and press the bell at the top. Switch it on, and press Allow when the iPhone asks.

<p align="center">
<img src="pictures/iphone-7.webp" width="32%" alt="Step 1">
<img src="pictures/iphone-8.webp" width="32%" alt="Step 2">
<img src="pictures/iphone-9.webp" width="32%" alt="Step 3">
</p>

You hear about every ring, everyone who is let in by their face, and every key that is used.

## Hey Siri, open the door

Does the service run on a Mac? Then every key that never ends has a tab called Siri, with a button that adds the shortcut. The iPhone has to have that Mac's owner in its contacts.

Anywhere else, make it by hand in the Shortcuts app:

1. New shortcut, called what you want to say: `Open the door`.
2. Add **Get Contents of URL**. The URL is your link up to the `#`, with `open` after it: `https://door.example.ts.net/open`
3. Under its arrow, **Method** is POST. Add a **Header**: `x-door-key`, and as its text what comes after the `#` in your link.
4. Add **Get Dictionary Value**, for the key `said`.
5. Add **Show Result**. Siri reads it out.

Take the key back, and Siri can't open the door either.
