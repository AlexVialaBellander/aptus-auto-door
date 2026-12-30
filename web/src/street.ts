/** What is where in the paintings of the entrance, as home.toml says and door/home.py explains. The server writes it into
 *  the page, so it is there before anything is drawn. */
export type Spot = readonly [x: number, y: number] // pixels
export type Box = readonly [left: number, top: number, right: number, bottom: number]
export type Line = readonly [x: number, y: number, toX: number, toY: number]
export type Leaf = readonly [hingeBottom: Spot, hingeTop: Spot, handleTop: Spot, handleBottom: Spot]

type Street = {
  entrance: Box
  door: Leaf
  size: readonly [wide: number, high: number]
  eye: readonly [along: number, up: number, away: number]
  seconds: readonly [opening: number, open: number, closing: number]
  glass: readonly (readonly Spot[])[]
  handle: readonly Spot[]
  light: Box | null
  windows: readonly Box[]
  ledges: readonly Line[]
  tree: { foot: Spot; top: number; ledges: readonly Line[] } | null
}

export const street = JSON.parse(document.getElementById("street")?.textContent ?? "") as Street

/** Every painting is this big. */
export const [WIDE, HIGH] = [1024, 1536]

const real = (number: number) => number.toFixed(5)
/** For a shader, where a painting runs from 0 to 1. */
export const vec2 = ([x, y]: Spot) => `vec2(${real(x / WIDE)}, ${real(y / HIGH)})`
export const vec4 = ([left, top, right, bottom]: Box) =>
  `vec4(${real(left / WIDE)}, ${real(top / HIGH)}, ${real(right / WIDE)}, ${real(bottom / HIGH)})`
