/** How bright a spot is, and when its light comes past. x runs from 0 to about 4, y from 0 at the top to 1. */
export type Light = (x: number, y: number) => readonly [light: number, when: number]
type Next = () => number

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const mix = (from: number, to: number, part: number) => from + (to - from) * part
export const smooth = (from: number, to: number, value: number) => {
  const part = clamp((value - from) / (to - from))
  return part * part * (3 - 2 * part)
}
/** 1 in the middle, and gone a few `wide` away. */
const bump = (away: number, wide: number) => Math.exp(-((away / wide) ** 2))

/** The same number, 0 to 1, for the same spot. */
export const chanceAt = (x: number, y: number) => {
  const mixed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return mixed - Math.floor(mixed)
}

/** Rough like cloud and water: big soft bumps with smaller and smaller ones on top. */
function rough(x: number, y: number, layers: number): number {
  let [sum, much, all] = [0, 0.5, 0]
  for (let layer = 0; layer < layers; layer++) {
    const [left, top] = [Math.floor(x), Math.floor(y)]
    const [right, down] = [smooth(0, 1, x - left), smooth(0, 1, y - top)]
    const above = mix(chanceAt(left, top), chanceAt(left + 1, top), right)
    const below = mix(chanceAt(left, top + 1), chanceAt(left + 1, top + 1), right)
    sum += much * mix(above, below, down)
    all += much
    ;[x, y, much] = [x * 2.03 + 17.1, y * 2.03 + 9.2, much / 2]
  }
  return sum / all
}

/** Two curtains, sharp at the foot, with rays going up. */
function northernLights(next: Next): Light {
  const start = next() * 99
  const curtains = [0, 1].map((back) => ({
    at: start + back * 13,
    foot: 0.78 + back * 0.2 + next() * 0.1,
    strong: 0.9 + next() * 0.3,
  }))
  return (x, y) => {
    let [light, when] = [0, 0]
    for (const { at, foot, strong } of curtains) {
      const up = foot + (rough(x * 0.7 + at, 1.7, 3) - 0.5) * 1.5 - y
      const ray = rough(x * 5.5 + at, 0.4, 2) ** 2.2 * 2.9
      const here = Math.exp(up < 0 ? up * 22 : -up * (4.6 - ray * 2)) * (0.14 + ray) * strong
      if (here > light * 0.6) when = x * 2.1 + at + up
      light += here
    }
    return [light ** 1.3, when]
  }
}

/** The sea from the shore, with the moon on it. */
function sea(next: Next): Light {
  const [at, moon, narrow] = [next() * 99, 0.7 + next() * 2.7, 0.12 + next() * 0.12]
  return (x, y) => {
    const far = 0.16 / (y + 0.09)
    const aside = (x - moon) * far
    const crest = (1 - Math.abs(2 * rough(aside * 7 + at, far * 20, 4) - 1)) ** 5
    const path = bump(x - moon, narrow + 0.75 * y)
    const light = crest * (0.16 + 0.35 * bump(x - moon, 1.9) + 1.35 * path) + 0.42 * path * (1 - y) ** 2
    return [light, far * 11.7 + aside]
  }
}

/** Smoke in the dark, with a lamp under it. */
function smoke(next: Next): Light {
  const [at, lamp] = [next() * 99, 0.6 + next() * 2.8]
  return (x, y) => {
    const [aside, down] = [rough(x * 0.9 + at, y * 1.2 + at, 4), rough(x * 0.9 + at + 5.2, y * 1.2 + 1.3, 4)]
    const thick = rough(x * 1.1 + 3.6 * aside + at, y * 1.6 + 3.6 * down, 6)
    const lit = 0.25 + 1.6 * bump(x - lamp, 1.5) * (0.45 + 0.75 * y)
    return [smooth(0.34, 0.68, thick) ** 2 * lit, thick * 7 - y * 2 + x * 0.8]
  }
}

type Line = { from: [number, number]; to: [number, number]; since: number; wide: number }

/** One strike with its branches, and the clouds it lights up. */
function lightning(next: Next): Light {
  const lines: Line[] = []
  const strike = (x: number, y: number, until: number, way: number, wide: number, since: number, depth: number) => {
    while (x < until && y > -0.15 && y < 1.15) {
      const back = depth ? 0 : (0.5 - y) * 0.2
      const [endX, endY] = [x + 0.05 + next() * 0.15, y + way * 0.1 + (next() - 0.5) * 0.4 + back]
      lines.push({ from: [x, y], to: [endX, endY], since, wide })
      if (depth < 2 && next() < (depth ? 0.2 : 0.34)) {
        const out = (next() < 0.5 ? -1 : 1) * (1.3 + next())
        strike(endX, endY, endX + 0.3 + next() * 0.9, out, wide / 2, since + 0.1, depth + 1)
      }
      ;[x, y, since] = [endX, endY, since + 0.12]
    }
  }
  const main = 0.05
  strike(-0.1, 0.25 + next() * 0.5, 4.3, 0, main, 0, 0)
  const [at, hit] = [next() * 99, 0.6 + next() * 2.8]
  return (x, y) => {
    let [core, away, when] = [0, 9, 0]
    for (const { from, to, since, wide } of lines) {
      const [right, down] = [to[0] - from[0], to[1] - from[1]]
      const long = Math.sqrt(right * right + down * down) || 1e-6
      const part = clamp(((x - from[0]) * right + (y - from[1]) * down) / (long * long))
      const [aside, above] = [x - from[0] - part * right, y - from[1] - part * down]
      const far = Math.sqrt(aside * aside + above * above)
      const here = bump(far, wide) * 1.4 * (wide / main) ** 0.9
      if (here > core) [core, when] = [here, since + part * long]
      if (wide === main) away = Math.min(away, far)
    }
    const close = bump(x - hit, 1.1)
    const cloud = Math.exp(-away * 4.2) * smooth(0.3, 0.7, rough(x * 1.1 + at, y * 1.5 + at, 4))
    return [core * (0.55 + 0.6 * close) + cloud * (0.12 + 0.5 * close), when * 1.6]
  }
}

/** First light behind the edge of something very big. */
function dawn(next: Next): Light {
  const [middle, big, top] = [1 + next() * 2, 4 + next() * 3, 0.5 + next() * 0.2]
  const [sun, at] = [middle + (next() - 0.5) * 1.2, next() * 99]
  return (x, y) => {
    const under = big - Math.hypot(x - middle, y - top - big)
    const wide = bump(x - sun, 2.2)
    if (under > 0) return [Math.exp(-under * 30) * (0.2 + 0.7 * wide), x]
    const ray = 0.55 + 0.9 * rough(Math.atan2(0.12 - under, x - sun) * 5 + at, 1, 2)
    const near = Math.exp(-Math.abs(x - sun) / 0.62)
    const sky = Math.exp(under * 1.7) * near * 1.15 * ray + Math.exp(under * 3.6) * wide * 0.42
    return [Math.exp(under * 13) * (0.25 + wide) + sky, Math.abs(x - sun) * 2 - under * 6]
  }
}

/** Something that wakes up and slowly dies away, again and again. */
function pulse(next: Next): Light {
  const [rise, beats] = [0.13, [] as { at: number; high: number }[]]
  for (let at = -0.5 + next() * 0.4; at < 4.1; at += 0.55 + next() * 0.95)
    beats.push({ at, high: 0.38 + next() * 0.62 })
  return (x, y) => {
    let [high, since] = [0, 9]
    for (const beat of beats) {
      if (x <= beat.at) break
      since = x - beat.at
      high = Math.max(high, beat.high * Math.min(1, since / rise) * Math.exp(-Math.max(0, since - rise) * 0.85))
    }
    const under = y - (1 - high * 0.97)
    if (under < 0) return [Math.exp(under * 14) * 0.16, x]
    const fading = Math.exp(-under * 11 - since * 0.5) * 0.55
    return [0.13 + fading + bump(since - rise, rise) * (1.15 - under * 0.55), x * 1.8 + under]
  }
}

export const LIGHTS = [northernLights, sea, smoke, lightning, dawn, pulse] as const
