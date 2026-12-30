import { useEffect, useRef, type PointerEvent } from "react"

import { easel, framing, hang, putAway, whileSeen } from "@/entry"
import { feel } from "@/lib/feel"
import { HIGH, street, vec4, WIDE } from "@/street"
import { FOOT } from "@/swing"

const LETTER = { wide: 4.2, high: 7 } // pixels
const INK = " ·:17C4F3259EA6D0B8" // from the least to the most of it
const COMING = 1.1 // seconds, from the ground up
const FPS = 30
const calm = window.matchMedia("(prefers-reduced-motion: reduce)")

const { entrance, tree, windows } = street
const PANES = street.glass.length ? street.glass.flat() : street.door
const [ACROSS, UP] = [PANES.map(([x]) => x), PANES.map(([, y]) => y)]
const GLASS = [Math.min(...ACROSS), Math.min(...UP), Math.max(...ACROSS), Math.max(...UP)] as const
const TALL = FOOT - street.door[1][1] // of the door, in pixels
const [ROOT, TOP] = tree ? [tree.foot, tree.top] : [[0, HIGH] as const, 0]

const PAINT = `
precision highp float;
uniform sampler2D picture;  // three next to each other, see tools/paint.py
uniform sampler2D letters;
uniform vec2 size, cell;    // pixels
uniform vec4 view;          // the part of the painting that shows: left, top, width, height
uniform float seconds, since, searching, locked;
uniform vec3 press;         // where on the painting, and how long ago

const vec2 REAL = vec2(${WIDE}., ${HIGH}.);
const vec4 ENTRANCE = ${vec4(entrance)}, GLASS = ${vec4(GLASS)};

float chance(vec2 at) { return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 i = floor(at), f = smoothstep(0., 1., fract(at));
  return mix(mix(chance(i), chance(i + vec2(1., 0.)), f.x), mix(chance(i + vec2(0., 1.)), chance(i + 1.), f.x), f.y);
}
float within(vec2 at, vec4 sides) {
  vec2 in_ = step(sides.xy, at) * step(at, sides.zw);
  return in_.x * in_.y;
}
vec3 part(float which, vec2 at) { return texture2D(picture, vec2((clamp(at.x, .003, .997) + which) / 3., at.y)).rgb; }
float limb(vec2 at, vec2 from, vec2 to, float thick) {
  vec2 along = to - from;
  return length(at - from - along * clamp(dot(at - from, along) / dot(along, along), 0., 1.)) - thick;
}

// The top of the tree goes furthest, and the twigs shiver on their own.
vec2 blown(vec2 at) {
  float high = clamp((${(ROOT[1] / HIGH).toFixed(3)} - at.y) / ${((ROOT[1] - TOP) / HIGH).toFixed(3)}, 0., 1.);
  float wind = .5 + .9 * cloud(vec2(seconds * .35 - at.y, 3.)) * sin(seconds * 1.25 - high * .9);
  float shiver = sin(seconds * 3.7 + at.x * 60. + at.y * 45.) * smoothstep(.0, .12, abs(at.x - ${(ROOT[0] / WIDE).toFixed(3)}));
  return at - vec2(.021 * pow(high, 1.5) * wind + .003 * high * shiver, 0.);
}

// Somebody walks past behind the glass, now and then.
float passer(vec2 at) {
  float turn = floor(seconds / 13.), on = (fract(seconds / 13.) * 13. - 2.) / 5.5;
  if (on < 0. || on > 1.) return 0.;
  float way = chance(vec2(turn, 5.)) < .5 ? 1. : -1.;
  vec2 q = (at * REAL - vec2(${((GLASS[0] + GLASS[2]) / 2).toFixed(1)}, ${(FOOT + 5).toFixed(1)})) * ${(273 / TALL).toFixed(3)} - vec2(way * (on - .5) * 348., 0.);
  float step_ = sin(on * 24.), body = limb(q, vec2(0., -178.), vec2(0., -105.), 25.);
  body = min(body, length((q - vec2(way * 3., -222.)) * vec2(1., .85)) - 17.);
  body = min(body, min(limb(q, vec2(0., -100.), vec2(24. * step_, 0.), 11.), limb(q, vec2(0., -100.), vec2(-24. * step_, 0.), 11.)));
  return smoothstep(5., -5., body);
}

float room(vec2 at) {
  float lit = 0.;
  ${windows.map((sides, one) => `lit += within(at, ${vec4(sides)}) * step(.62, chance(vec2(floor(seconds / ${(6.1 + one * 1.3).toFixed(1)} + ${(one * 0.37).toFixed(2)}), ${one}.)));`).join("\n  ")}
  return lit;
}

vec3 street(vec2 at) {
  vec3 color = part(0., at);
  float glass = 1. - smoothstep(.16, .42, max(color.r, max(color.g, color.b)));
  color = mix(color, vec3(.95, .62, .24) * (.6 + .4 * cloud(at * 40.)), room(at) * glass);
  float warm = smoothstep(.12, .3, color.r - color.b) * within(at, GLASS);
  color *= 1. - .86 * warm * passer(at);

  // A car goes by: its light crosses the house, and the tree's shadow runs the other way.
  float car = (fract(seconds / 9. + .72) * 9.) / 2.6;
  float beam = car < 1. ? exp(-pow((at.x + at.y * .22 - mix(-.35, 1.5, car)) / .17, 2.)) * smoothstep(.9, .6, at.y) : 0.;
  float shade = part(2., vec2(at.x - .1 + .3 * (car - .5), at.y)).r;
  color *= 1. + beam * (.45 - 1.05 * shade);
  color += beam * (1. - shade) * vec3(.07, .07, .085);

  vec2 moved = blown(at);
  return mix(color, part(1., moved) * (1. + .5 * beam), part(2., moved).r);
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 place = floor(pixel / cell), inside = pixel - place * cell;
  vec2 here = view.xy + pixel / size * view.zw, middle = view.xy + (place + .5) * cell / size * view.zw;
  float luck = chance(place);

  vec3 color = street(here) * .84, rough_ = street(middle);
  float light = max(rough_.r, max(rough_.g, rough_.b));

  // A press runs out over the house. At a locked door it stops, in red.
  float ring = exp(-pow((length((middle - press.xy) * vec2(1., 1.5)) - press.z * .75) / .05, 2.)) * exp(-press.z * 1.6);
  vec2 there = clamp(press.xy, ENTRANCE.xy, ENTRANCE.zw);
  float reached = press.z - length((there - press.xy) * vec2(1., 1.5)) / .75;
  float no = locked * within(middle, ENTRANCE) * step(0., reached) * exp(-reached * 1.7) * (.72 + .28 * cos(reached * 21.));
  // While it looks for the door, a light goes up and down.
  float scan = searching * exp(-pow((place.y * cell.y / size.y - .5 - .55 * sin(seconds * 1.7)) / .07, 2.));

  float busy = clamp(ring * 2. + scan + no, 0., 1.);
  float turn = floor(seconds * mix(.7, 11., busy) + luck * 9.);
  float much = light * (.8 + .4 * cloud(place * .09 + vec2(seconds * .5, seconds * .16)));
  much += (chance(place + turn * .137) - .5) * .17 * smoothstep(.0, .3, much) + ring * .5 + scan * .28 + no * .35;

  float arrives = 1. - place.y * cell.y / size.y + luck * .35, passed = since / ${COMING.toFixed(1)} * 1.35 - arrives;
  float come = step(0., passed);
  much = clamp(much + .5 * exp(-passed * 9.) * come, 0., 1.);

  float letter = floor(much * ${(INK.length - 1).toFixed(1)} + .5);
  float ink = texture2D(letters, vec2((letter * cell.x + inside.x) / (cell.x * ${INK.length}.), inside.y / cell.y)).a;
  color += ring * vec3(.34, .55, 1.) * .9 + scan * vec3(.16, .22, .34) * 1.3;
  color = mix(color, vec3(1., .3, .26) * (.45 + light), min(1., no * 1.5));
  gl_FragColor = vec4(color * come * (.27 + ink * min(1., .4 + much)), 1.);
}`

/** All the characters next to each other, for the shader to pick from. */
function lettersOf(wide: number, high: number, font: string) {
  const pen = new OffscreenCanvas(wide * INK.length, high).getContext("2d")
  if (!pen) return null
  pen.fillStyle = "white"
  pen.textAlign = "center"
  pen.textBaseline = "middle"
  pen.font = `700 ${high}px ${font}`
  Array.from(INK).forEach((one, at) => pen.fillText(one, (at + 0.5) * wide, high / 2))
  return pen.canvas
}

/** What someone without a key sees of the street: the painting in characters, and it lives. `locked` is when there is
 *  no key, so the door says no. */
export function CodeEntry({ searching = false, locked = false }: { searching?: boolean; locked?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pressed = useRef({ x: 0, y: 0, at: -99 })
  useEffect(() => {
    const at = canvas.current
    const tools = at && easel(at, PAINT)
    if (!at || !tools) return
    const { gl, set } = tools
    const [seconds, since, press] = ["seconds", "since", "press"].map(set)
    const picture = new Image()
    let [frame, drawn, began, ready] = [0, 0, 0, false]

    const sharp = window.devicePixelRatio
    const cell = [Math.round(LETTER.wide * sharp), Math.round(LETTER.high * sharp)] as const
    const letters = lettersOf(...cell, getComputedStyle(at).fontFamily)
    if (!letters) return

    const measure = () => {
      const { clientWidth: wide, clientHeight: high } = at
      at.width = Math.round(wide * sharp)
      at.height = Math.round(high * sharp)
      gl.viewport(0, 0, at.width, at.height)
      const { left, top, width, height } = framing(wide, high)
      gl.uniform2f(set("size"), at.width, at.height)
      gl.uniform4f(set("view"), left, top, width, height)
    }
    const draw = () => {
      const now = performance.now() / 1000
      gl.uniform1f(seconds ?? null, calm.matches ? 0 : now % 3600)
      gl.uniform1f(since ?? null, calm.matches ? 99 : now - began)
      gl.uniform3f(press ?? null, pressed.current.x, pressed.current.y, now - pressed.current.at)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      drawn = now
    }
    const keepDrawing = () => {
      if (performance.now() / 1000 - drawn > 1 / FPS - 0.004) draw()
      if (!calm.matches) frame = requestAnimationFrame(keepDrawing)
    }
    const resized = new ResizeObserver(() => {
      measure()
      draw()
    })
    picture.src = "characters.webp"
    picture.decode().then(
      () => {
        hang(tools, { picture, letters })
        gl.uniform2f(set("cell"), ...cell)
        gl.uniform1f(set("searching"), Number(searching))
        gl.uniform1f(set("locked"), Number(locked))
        began = performance.now() / 1000
        ready = true
        resized.observe(at)
        keepDrawing()
      },
      () => {} // the words are enough
    )
    const unwatch = whileSeen(at, (seen) => {
      cancelAnimationFrame(frame)
      if (seen && ready) keepDrawing()
    })
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
      unwatch()
      putAway(at, gl)
    }
  }, [searching, locked])

  const touch = ({ clientX, clientY, currentTarget }: PointerEvent<HTMLCanvasElement>) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect()
    const view = framing(width, height)
    const x = view.left + ((clientX - left) / width) * view.width
    const y = view.top + ((clientY - top) / height) * view.height
    pressed.current = { x, y, at: performance.now() / 1000 }
    const [across, down] = [x * WIDE, y * HIGH]
    if (locked && across > entrance[0] && across < entrance[2] && down > entrance[1] && down < entrance[3])
      feel("failed")
  }
  return <canvas ref={canvas} onPointerDown={touch} aria-hidden className="absolute inset-0 size-full" />
}
