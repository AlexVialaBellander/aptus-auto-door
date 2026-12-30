# How the paintings work

The image model paints still pictures and nothing else. Everything that moves is worked out by the page, on your phone. This is
how the two fit together. To make your own, follow [your home](home.md) instead.

## One photo, twenty paintings

<img src="pictures/family.webp" alt="All paintings of one house. The number on each is how many steps it is from the photo: the sunny summer day is 1, the evenings are 4">

The number is how many steps a painting is from the photo. Only number 1 has seen it. The blue ones are the way to the open door:
a sunny summer day, a grey winter day, a winter evening, and that evening without the door leaf.

We take small steps because the model leaves things behind. Ask for an evening straight from a sunny day, and the streaks of sun stay on
the walls. From a grey day there are none to leave. Even so the prompt for the evening has to say it: "The sun is gone: NO sunlight, NO streaks, NO
leaf shadows on any wall."

Every request holds the painting to start from, an example of the painter's hand, a list of all that must stay where it is, and the one
thing to change. All of them are in [tools/paint.py](../tools/paint.py), and `--print` shows them without painting anything.

## Nothing may move

If the entrance sits a little to the left on rainy days, the house jumps when it starts to rain. So the page's pictures have to lie
on top of each other.

<img src="pictures/edges.webp" alt="The edges of the entrance in the sun, in the evening, and both on top of each other">

Colours can't tell, since they are meant to change. Edges can. We take the edges of the entrance in both paintings, slide one over the
other, and see where they fit best. More than 4 pixels away, and it is painted again. In the set above no entrance is more than 2.2
pixels off, in pictures 1536 pixels high.

## The tree, and the depth map

Snow has to fall behind the tree as well as in front of it, so the page must know which pixels are tree.

<img src="pictures/depth.webp" alt="The painting, a picture of how near everything in it is, and only the tree cut out of that">

In the middle is a depth map: the lighter, the nearer. [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2), the
small one, made it from the painting alone, on our own computer. It has seen so many pictures that it can guess how far away things
are from only one.

At first every painting had one, and near things slid a little more than far ones, as if you moved your head. It looked bad, so we threw
it out with all 19 maps. What is left is the tree, cut out of one of them. Up on the wall that is easy: all that is lighter than a certain
grey is tree. Further down the pavement gets as light as the wooden frame, so there each row is compared with the ground next to it. The black box at the bottom was too dark for both, and its corners are drawn in by hand.

The tool you get does it more simply, without a depth map. It has the evening painted once more without the tree, and what
differs between the two is the tree.

## Snow with a distance

<img src="pictures/flakes.webp" alt="Snow coloured by distance over the painting: blue in front of the tree, white behind it. Next to it the same from the side, from you at 0 to the wall at 1, with the tree at 0.62">

Each of the 3,200 flakes gets a distance, from 0.15 right in front of you to 1 at the wall. All the rest follows from it. A flake twice as
near is twice as big and falls twice as fast. It lands where the ground is at that distance:

```
y = horizon + (foot of the wall - horizon) / distance
```

In our painting the horizon is at 1020 pixels from the top and the foot of the wall at 1289. The same line the other way around
tells how far away the tree and the box around it stand: in each column of the picture, where they meet the ground. The trunk is at
0.62. Whatever lands behind them is hidden by them, so nothing sticks to their upright sides. 7 in 100 land on a balcony rail, a
window sill or the frame around the tree instead of the ground. Close to the wall they turn yellow in the light of the lamp.

Rain is the same with 1,800 drops, longer and faster. One in three leaves a ring on the wet ground. A ring lies flat, so it looks
as flat as our eye is low: 2 metres up and 29 away, so next to the tree it is 9 times as wide as high. It is all in
[web/src/weather.ts](../web/src/weather.ts), and runs on the graphics chip of the phone.

## The door, in three dimensions

<img src="pictures/eye.webp" alt="From above, to scale: the camera stands 24.86 metres along the wall, 15.61 metres away from it and 2.09 metres up, so it sees the door from 57 degrees to the side. The door is 0.85 metres wide and opens towards the street">

A painting is flat, but two things we know about it aren't: how big the door really is, and where the camera stood. The four corners of the
shut door in the painting, together with its width and height in metres, give the place in the painting for any spot on the wall. For
a spot in front of the wall, like the edge of an open door, we follow the line of sight from the camera through it until it hits the wall:

```
spot on the wall = camera + (spot - camera) * away / (away - out)
```

`away` is how far the camera is from the wall, and `out` how far the spot is. Now the page can turn the leaf to any angle, and knows for each
pixel which part of the door it shows, or the hall behind. It moves like a motor does: it gets going, runs evenly and slows down.

This is why it matters where you stood. We didn't know, and had to work it out afterwards from everything straight in the photos. With the wrong
place the door still opens, but it looks as if it hangs on another wall. It is all in [web/src/swing.ts](../web/src/swing.ts).

## The hall behind it

<img src="pictures/hall.webp" alt="The hall drawn in flat colours with the right perspective, and the same hall painted">

Image models paint light well and perspective badly. When we asked for the hall behind the door, the walls ran the wrong way. What worked in
the third round was to draw it first: the wall, the two boards, the lift and the skirting board in flat colours, each corner put there by the same
formula as the door. Then the model only had to paint over it, and it kept every line.

The tool asks for the hall in words, and that was good enough for the house in the example. If yours comes out crooked, draw it first.

## The way up

<img src="pictures/model.webp" alt="A plain model of the hall, the lift, the stairs and the corridor, the same painted over, and the lift moved to a corner by itself">

The same trick again. We built the hall, the lift and the corridor to scale in [Blender](https://www.blender.org) from nine photos, as plain
boxes. The model painted over a picture of it. Then the lift was cut out and put in a corner by itself, so that the page can move it
up along the dotted line.

Without a lift you don't need any of this: describe the way in words, as in [your home](home.md#5-the-way-up).
