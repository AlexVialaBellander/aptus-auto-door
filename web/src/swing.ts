/** The street door: when it moves, and how it looks from where the painting was made. */
import { HIGH, street, WIDE, type Box, type Leaf, type Spot } from "@/street"

const [opening, open, closing] = street.seconds
export const TIMING = { green: 0.8, opening, open, closing }

/** One opening. It starts when the reader turns green, and `from` is how open the door already was. */
export type Swing = { start: number; from: number }
export type Phase = "green" | "opening" | "open" | "closing" | "shut"

export const seconds = () => performance.now() / 1000

/** Where the door is now: `turned` goes from 0 shut to 1 wide open, `left` is how much of this phase remains. */
export function swingAt({ start, from }: Swing, now: number): { phase: Phase; turned: number; left: number } {
  const steps = [
    { phase: "green", lasts: from ? 0 : TIMING.green, turned: () => from },
    { phase: "opening", lasts: TIMING.opening * (1 - from), turned: (done: number) => from + (1 - from) * eased(done) },
    { phase: "open", lasts: TIMING.open, turned: () => 1 },
    { phase: "closing", lasts: TIMING.closing, turned: (done: number) => 1 - eased(done) },
  ] as const
  let since = now - start
  for (const { phase, lasts, turned } of steps) {
    if (since < lasts) return { phase, turned: turned(since / lasts), left: lasts - since }
    since -= lasts
  }
  return { phase: "shut", turned: 0, left: Infinity }
}

/** A motor: gets going, runs evenly, slows down before it stops. */
function eased(done: number): number {
  if (done < 0.2) return (done * done) / 0.3
  return done < 0.7 ? (done - 0.1) / 0.75 : 1 - ((1 - done) * (1 - done)) / 0.45
}

type Point = readonly [number, number, number]
type Matrix = readonly [Point, Point, Point] // by column

const add = (a: Point, b: Point, times = 1): Point => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times]

// In metres from the bottom corner at the hinge: along the wall towards the handle, up, and into the house.
const HINGE: Point = [0, 0, 0]
const ALONG: Point = [street.size[0], 0, 0]
const UP: Point = [0, street.size[1], 0]
const OUT: Point = [0, 0, -street.size[0]]
const THICK = 0.055 // of its width
const EYE = { along: street.eye[0], up: street.eye[1], away: street.eye[2] }

const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const times = (m: Matrix, p: Point): Point => add(add(add([0, 0, 0], m[0], p[0]), m[1], p[1]), m[2], p[2])

/** Where a spot on the wall is in the painting, from the four corners of the door. */
function wallOf([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Leaf): Matrix {
  const [dx, dy] = [x3 - x2, y3 - y2]
  const [ex, ey] = [x1 - x2, y1 - y2]
  const [fx, fy] = [x0 - x3 + x2 - x1, y0 - y3 + y2 - y1]
  const size = dx * ey - dy * ex
  const [g, h] = [(fx * ey - fy * ex) / size, (dx * fy - dy * fx) / size]
  const [wide, high] = street.size
  return [
    [(x3 - x0 + g * x3) / wide, (y3 - y0 + g * y3) / wide, g / wide],
    [(x1 - x0 + h * x1) / high, (y1 - y0 + h * y1) / high, h / high],
    [x0, y0, 1],
  ]
}
const WALL = wallOf(street.door)
/** A spot on the wall, in metres, in pixels of the painting. */
export function onWall(along: number, up: number): Spot {
  const [x, y, w] = times(WALL, [along, up, 1])
  return [x / w, y / w]
}
/** Eye height is the same line everywhere, and the pavement gets lower in the painting the closer it is. */
export const HORIZON = onWall(ALONG[0] / 2, EYE.up)[1]
export const FOOT = onWall(ALONG[0] / 2, 0)[1]

/** From a flat piece of the world (across, up, corner) to the painting, 0 to 1 both ways. */
function seen(across: Point, up: Point, corner: Point): Matrix {
  const onto = ([x, y, z]: Point, spot: 0 | 1): Point => {
    const [far, high, deep] = [x * EYE.away + z * EYE.along, y * EYE.away + z * EYE.up, z + spot * EYE.away]
    const [px, py, w] = times(WALL, [far, high, deep])
    return [px / WIDE, py / HIGH, w]
  }
  return [onto(across, 0), onto(up, 0), onto(corner, 1)]
}
function inverse([a, b, c]: Matrix): Matrix {
  const [x, y, z] = [cross(b, c), cross(c, a), cross(a, b)]
  const size = dot(a, x)
  return [
    [x[0] / size, y[0] / size, z[0] / size],
    [x[1] / size, y[1] / size, z[1] / size],
    [x[2] / size, y[2] / size, z[2] / size],
  ]
}
const after = (second: Matrix, first: Matrix): Matrix => [
  times(second, first[0]),
  times(second, first[1]),
  times(second, first[2]),
]

const LEAF_SHUT = seen(ALONG, UP, HINGE)
export const GROUND = inverse(seen(ALONG, OUT, HINGE)).flat()

/** For every flat piece of the door: which spot of the painting, or of the piece itself, a pixel shows. */
export function doorAt(turned: number) {
  const angle = (turned * Math.PI) / 2
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const across = add(add([0, 0, 0], ALONG, cos), OUT, sin)
  const facing = add(add([0, 0, 0], ALONG, -sin), OUT, cos)
  const inside = facing[0] * EYE.along - facing[2] * EYE.away < 0 // we see the side that faces the lobby when shut
  const corner = inside ? add(HINGE, facing, -THICK) : HINGE
  return {
    leaf: after(LEAF_SHUT, inverse(seen(across, UP, corner))).flat(),
    edge: inverse(seen(add([0, 0, 0], facing, -THICK), UP, add(HINGE, across))).flat(),
    turn: [cos, sin] as const,
    inside,
  }
}

/** The part of the painting where anything of the door can show while it moves. */
export const REACH: Box = (() => {
  const spots = Array.from({ length: 19 }, (_, step) => {
    const angle = (step / 18) * (Math.PI / 2)
    const across = add(add([0, 0, 0], ALONG, Math.cos(angle)), OUT, Math.sin(angle))
    const flat = seen(across, UP, HINGE)
    return [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].map(([along = 0, up = 0]) => {
      const [x, y, w] = times(flat, [along, up, 1])
      return [(x / w) * WIDE, (y / w) * HIGH] as const
    })
  }).flat()
  const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)]
  const room = (FOOT - Math.min(...ys)) * 0.25 // its edge, and the shadow on the ground
  return [Math.min(...xs) - room, Math.min(...ys) - room, Math.max(...xs) + room, Math.max(...ys) + room]
})()
