import { cn } from "cn"
import { useEffect, useRef, useState } from "react"

import { door, type Scene } from "@/lib/api"
import { HIGH, street, vec2, vec4, WIDE, type Box, type Spot } from "@/street"
import { doorAt, FOOT, GROUND, onWall, REACH, swingAt, type Swing } from "@/swing"
import { buildProgram, standing, weather } from "@/weather"

const { entrance, glass, light } = street
const [bottom, top] = street.door
const TALL = FOOT - top[1] // of the door, in pixels
const OPENS_TO = Math.sign(bottom[0] - street.door[3][0]) // -1: its hinges are on the left

/** The part of the painting with the doorway in it, and the glass beside the door. */
const PLACE = ((): Box => {
  const spots = [...street.door, ...glass.flat()]
  const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)]
  return [
    Math.floor(Math.min(...xs)) - 4,
    Math.floor(Math.min(...ys)) - 4,
    Math.ceil(Math.max(...xs)) + 4,
    Math.ceil(Math.max(...ys)) + 4,
  ]
})()
const [LEFT, TOP, RIGHT, BOTTOM] = PLACE

const CORNERS = "attribute vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }"
const PAINT = `
precision highp float;
uniform sampler2D painting, night;
uniform sampler2D doorway;  // what is behind the door and the glass, only in PLACE
uniform sampler2D parts;    // the same place. Red: the door's frame and handle, green: its glass, blue: glass beside it
uniform vec2 size;
uniform vec4 view;     // the part of the painting that shows: left, top, width, height
uniform float lit, ready;
uniform mat3 leaf, edge, ground;  // see swing.ts
uniform vec2 turn;     // cosine and sine of how far the door has turned
uniform float inside;  // 1 when we see the side of the door that faces the hall

const vec2 PIXELS = vec2(${WIDE}., ${HIGH}.);
const vec4 ENTRANCE = ${vec4(entrance)}, PLACE = ${vec4(PLACE)}, REACH = ${vec4(REACH)};
const vec2 SOFT = 12. / PIXELS;

// The hall and the lamp light up with the door. Only what is warm at night does, so the frame keeps its daylight.
vec3 painted(vec2 at) {
  vec2 rim = smoothstep(ENTRANCE.xy - SOFT, ENTRANCE.xy + SOFT, at) * smoothstep(ENTRANCE.zw + SOFT, ENTRANCE.zw - SOFT, at);
  vec3 day = texture2D(painting, at).rgb, dark = texture2D(night, at).rgb * 1.25;
  float warm = smoothstep(.025, .25, dark.r - dark.b) * smoothstep(-.12, .04, dark.r - day.r);  // light never makes it darker
  return mix(day, dark, rim.x * rim.y * lit * warm);
}
vec3 behind(vec2 at) { return texture2D(doorway, (at - PLACE.xy) / (PLACE.zw - PLACE.xy)).rgb; }
vec3 made(vec2 at) {
  vec2 p = (at - PLACE.xy) / (PLACE.zw - PLACE.xy);
  return any(lessThan(p, vec2(0.))) || any(greaterThan(p, vec2(1.))) ? vec3(0.) : texture2D(parts, p).rgb;
}
vec2 onto(mat3 flat_, vec2 at) { vec3 p = flat_ * vec3(at, 1.); return p.z == 0. ? vec2(-9.) : p.xy / p.z; }

vec3 swung(vec3 color, vec2 spot) {
  float open = turn.y;
  vec3 gap = made(spot);
  color = mix(color, behind(spot) * (.75 + .3 * lit), min(gap.r + gap.g, 1.) * (open > 0. ? 1. : lit));

  // Its shadow on the pavement, away from the light of the hall.
  vec2 floor_ = onto(ground, spot);
  float along = clamp(dot(floor_, turn), 0., 1.);
  float beside = length(floor_ - turn * along);
  float away = dot(floor_, vec2(-turn.y, turn.x));
  if (floor_.y > 0. && spot.y > ${((FOOT - 0.2 * TALL) / HIGH).toFixed(4)}) color *= 1. - .5 * open * smoothstep(away > 0. ? .4 : .08, 0., beside);

  vec2 at = onto(leaf, spot);
  vec3 is = made(at);
  vec3 side = inside > .5 ? vec3(1.12, .98, .84) : vec3(1. - .3 * open);
  float clear = smoothstep(0., .16, open);
  vec3 glass = color * vec3(.8, .84, .86) + vec3(.022, .026, .034);
  color = mix(color, mix(painted(at), glass, max(clear, lit)), is.g);  // the hall shows once its light is on
  vec3 frame = mix(painted(at), texture2D(painting, at).rgb * side, clear);  // away from the lamp it has its own light
  color = mix(color, frame, is.r);

  vec2 rim = onto(edge, spot);
  if (rim.x > 0. && rim.x < 1. && rim.y > 0. && rim.y < 1. && rim.x * .055 * turn.x < turn.y)
    color = painted(${vec2(onWall(street.size[0] * 0.93, street.size[1] * 0.27))}) * (rim.x > .4 && rim.x < .6 ? .5 : .8);
  return color;
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  vec2 spot = view.xy + screen * view.zw;
  vec3 color = painted(spot);

  // The light spills onto the pavement, more when the door is open, and the reader turns green.
  vec2 spill = vec2(${((entrance[0] + entrance[2]) / 2).toFixed(1)} + ${(OPENS_TO * 0.15 * TALL).toFixed(1)} * turn.y, ${(FOOT + 0.11 * TALL).toFixed(1)});
  vec2 away = (spot * PIXELS - spill) / vec2(${(1.17 * TALL).toFixed(1)}, ${(0.8 * TALL).toFixed(1)});
  color = 1. - (1. - color) * (1. - vec3(.5, .24, .08) * exp(-dot(away, away)) * lit * (.7 + .3 * turn.y));
  color = mix(color, behind(spot), made(spot).b * lit);
  if (turn.y + lit > .004 && all(greaterThan(spot, REACH.xy)) && all(lessThan(spot, REACH.zw))) {
    vec2 dot_ = view.zw / size;  // four looks per pixel, or its thin edges are jagged
    color = .25 * (swung(color, spot + dot_ * vec2(-.375, -.125)) + swung(color, spot + dot_ * vec2(.125, -.375))
      + swung(color, spot + dot_ * vec2(.375, .125)) + swung(color, spot + dot_ * vec2(-.125, .375)));
  }
  ${light ? shines(light) : ""}

  gl_FragColor = vec4(color, 1.);
}`

/** The small light by the door. */
function shines([left, top, right, bottom]: Box) {
  return `vec2 off = abs(spot * PIXELS - vec2(${(left + right) / 2}, ${(top + bottom) / 2})) - vec2(${(right - left) / 2}, ${(bottom - top) / 2});
  float screen_ = length(max(off, 0.));
  color = mix(color, vec3(.3, 1., .5), ready * (smoothstep(1., 0., screen_) + .4 * exp(-screen_ * screen_ / 40.)));`
}

/** Which part of PLACE is what, drawn twice as big as the painting so its lines stay sharp. */
function partsOf(): OffscreenCanvas {
  const drawn = new OffscreenCanvas((RIGHT - LEFT) * 2, (BOTTOM - TOP) * 2)
  const pen = drawn.getContext("2d")
  if (!pen) return drawn
  pen.setTransform(2, 0, 0, 2, -LEFT * 2, -TOP * 2)
  const line = (spots: readonly Spot[]) => {
    pen.beginPath()
    spots.forEach(([x, y]) => pen.lineTo(x, y))
  }
  const fill = (spots: readonly Spot[], color: string) => {
    line(spots)
    pen.fillStyle = color
    pen.fill()
  }
  pen.fillStyle = "#000"
  pen.fillRect(LEFT, TOP, RIGHT - LEFT, BOTTOM - TOP)
  for (const pane of glass) fill(pane, "#00f")
  pen.save()
  line(street.door)
  pen.clip()
  fill(street.door, "#f00")
  for (const pane of glass) fill(pane, "#0f0")
  pen.restore()
  line(street.handle)
  ;[pen.lineCap, pen.lineJoin, pen.lineWidth, pen.strokeStyle] = ["round", "round", TALL / 68, "#f00"]
  if (street.handle.length) pen.stroke()
  return drawn
}

const ROOM = 0.04 // around the tree and the entrance
const ACROSS = [entrance[0], entrance[2], street.tree?.foot[0] ?? entrance[0]]
const [FROM, TO] = [Math.min(...ACROSS) / WIDE - ROOM, Math.max(...ACROSS) / WIDE + ROOM]

/** Fill the frame, and keep the tree and the entrance in it. */
export function framing(wide: number, high: number) {
  const [shape, painted] = [wide / high, WIDE / HIGH]
  const [w, h] = shape < painted ? [shape / painted, 1] : [1, painted / shape]
  const within = (left: number, least: number, most: number) => Math.min(Math.max(left, least), most)
  const left = TO - FROM < w ? within((1 - w) * 0.42, TO - w, FROM) : (FROM + TO - w) / 2
  return { left: within(left, 0, 1 - w), top: (1 - h) * 0.94, width: w, height: h }
}

export type Easel = { gl: WebGLRenderingContext; start: () => void; set: (name: string) => WebGLUniformLocation | null }

/** Paints every point of a canvas with one shader. */
export function easel(canvas: HTMLCanvasElement, paint: string): Easel | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false })
  if (!gl) return null
  const program = buildProgram(gl, CORNERS, paint)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const start = () => {
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  }
  start()
  return { gl, start, set: (name) => gl.getUniformLocation(program, name) }
}

const NEAR = 4 // the texture slot with the tree in it

export function hang({ gl, set }: Easel, pictures: Record<string, TexImageSource>) {
  Object.entries(pictures).forEach(([name, picture], slot) => {
    gl.activeTexture(gl.TEXTURE0 + slot)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.uniform1i(set(name), slot)
  })
}

/** Tells when something comes into view and when it is gone, so nothing is drawn that nobody sees. */
export function whileSeen(at: Element, tell: (seen: boolean) => void) {
  const watcher = new IntersectionObserver((all) => tell(all.at(-1)?.isIntersecting === true))
  watcher.observe(at)
  return () => watcher.disconnect()
}

/** A browser only has room for a few of these, and is slow to notice that one is no longer on the page. */
export function putAway(canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
  if (!canvas.isConnected) gl.getExtension("WEBGL_lose_context")?.loseContext()
}

const calm = window.matchMedia("(prefers-reduced-motion: reduce)")

/** The entry as it looks outside right now, with a door that swings open. */
function Entry({ scene, swing, onShown }: { scene: Scene; swing: Swing | null; onShown: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const now = useRef(swing)
  const wake = useRef(() => {})
  const [shown, setShown] = useState(false)
  useEffect(() => {
    now.current = swing
    wake.current()
  }, [swing])

  const { painting, night, falling } = scene
  useEffect(() => {
    const at = canvas.current
    const tools = at && easel(at, PAINT)
    if (!at || !tools) return
    const { gl, start, set } = tools
    const [size, view, lit, ready] = ["size", "view", "lit", "ready"].map(set)
    const [leaf, edge, turn, inside] = ["leaf", "edge", "turn", "inside"].map(set)
    let [frame, gone, seen, light, green, drawn] = [0, false, true, 0, 0, 0]
    let frameOf = framing(1, 2)
    let fall: ReturnType<typeof weather> | null = null

    const measure = () => {
      const { clientWidth: wide, clientHeight: high } = at
      const sharp = Math.min(window.devicePixelRatio, 2)
      at.width = Math.round(wide * sharp)
      at.height = Math.round(high * sharp)
      frameOf = framing(wide, high)
      gl.viewport(0, 0, at.width, at.height)
    }
    const draw = (time: number) => {
      const { phase, turned } = now.current
        ? swingAt(now.current, time / 1000)
        : ({ phase: "shut", turned: 0 } as const)
      const passed = Math.min(0.1, time / 1000 - drawn)
      drawn = time / 1000
      light += ((phase === "shut" ? 0 : 1) - light) * (1 - Math.exp(-passed / 0.33))
      green += ((phase === "shut" || phase === "closing" ? 0 : 1) - green) * (1 - Math.exp(-passed / 0.2))
      start()
      const swung = doorAt(calm.matches ? 0 : turned)
      gl.uniformMatrix3fv(leaf ?? null, false, swung.leaf)
      gl.uniformMatrix3fv(edge ?? null, false, swung.edge)
      gl.uniform2f(turn ?? null, ...swung.turn)
      gl.uniform1f(inside ?? null, swung.inside ? 1 : 0)
      gl.uniform1f(ready ?? null, green)
      gl.uniform2f(size ?? null, at.width, at.height)
      const shows = [frameOf.left, frameOf.top, frameOf.width, frameOf.height] as const
      gl.uniform4f(view ?? null, ...shows)
      gl.uniform1f(lit ?? null, light)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      fall?.({ view: shows, seconds: (time / 1000) % 3600, lit: light })
      const still = phase === "shut" && light < 0.004 && !fall
      if (!still && seen) frame = requestAnimationFrame(draw)
    }

    const place = door.painting("doorway").then((all) => {
      const big = all.width / WIDE // it may be sharper than the others
      return createImageBitmap(all, LEFT * big, TOP * big, (RIGHT - LEFT) * big, (BOTTOM - TOP) * big)
    })
    const tree = street.tree ? door.painting("near").then(standing) : null
    Promise.all([door.painting(painting), door.painting(night), place, tree]).then(
      ([day, dark, doorway, stands]) => {
        if (gone) return
        hang(tools, {
          painting: day,
          night: dark,
          doorway,
          parts: partsOf(),
          near: stands?.picture ?? new ImageData(1, 1),
        })
        for (const hung of [day, dark, doorway]) hung.close() // the graphics chip has them now
        gl.uniformMatrix3fv(set("ground"), false, GROUND)
        if (falling !== "nothing" && !calm.matches) fall = weather(gl, falling, painting === night, NEAR, stands)
        wake.current = () => {
          cancelAnimationFrame(frame)
          frame = requestAnimationFrame(draw)
        }
        wake.current()
        setShown(true)
      },
      () => {} // the page works without its painting
    )
    measure()
    const again = () => {
      measure()
      wake.current()
    }
    const resized = new ResizeObserver(again)
    resized.observe(at)
    document.addEventListener("visibilitychange", again)
    const unwatch = whileSeen(at, (now) => {
      seen = now
      if (seen) wake.current()
    })
    return () => {
      gone = true
      wake.current = () => {}
      cancelAnimationFrame(frame)
      resized.disconnect()
      document.removeEventListener("visibilitychange", again)
      unwatch()
      putAway(at, gl)
    }
  }, [painting, night, falling])

  return (
    <canvas
      ref={canvas}
      aria-hidden
      onTransitionEnd={onShown}
      className={cn("absolute inset-0 size-full transition-opacity duration-1000", !shown && "opacity-0")}
    />
  )
}

type Hung = { id: number; scene: Scene }

/** The entry, and when the weather changes the new painting comes in over the last one. */
export function Street({ scene, swing, onShown }: { scene: Scene; swing: Swing | null; onShown?: () => void }) {
  const [hung, setHung] = useState<Hung[]>([{ id: 0, scene }]) // the newest is last, so on top
  const top = hung[hung.length - 1]
  if (top && (top.scene.painting !== scene.painting || top.scene.falling !== scene.falling))
    setHung([top, { id: top.id + 1, scene }])
  return hung.map((one) => (
    <Entry
      key={one.id}
      scene={one.scene}
      swing={swing}
      onShown={() => {
        setHung((all) => all.filter(({ id }) => id >= one.id))
        onShown?.()
      }}
    />
  ))
}
