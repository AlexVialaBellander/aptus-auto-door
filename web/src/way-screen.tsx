import { cn } from "cn"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { BLUE, clock, useDrawing } from "@/dots"
import { door, type WayUp } from "@/lib/api"
import { smooth } from "@/light"
import { ScreenHeader } from "@/sheet"
import type { Box, Spot } from "@/street"

type Lift = NonNullable<WayUp["lift"]>
type Step = WayUp["steps"][number]

const PRESSING = 1.5 // seconds before the lift goes
const GETTING_OUT = 0.5
const THERE = 3.2 // at the door, before it starts over
const AWAY = 0.9 // seconds the walker takes to fade out by then

const far = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1])
const long = (path: readonly Spot[]) =>
  path.slice(1).reduce((sum, spot, index) => sum + far(path[index] ?? spot, spot), 0)
function along(path: readonly Spot[], pixels: number): Spot {
  let left = pixels
  for (let index = 1; index < path.length; index++) {
    const [from, to] = [path[index - 1], path[index]]
    if (!from || !to) break
    const part = left / far(from, to)
    if (part <= 1) return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]
    left -= far(from, to)
  }
  return path[path.length - 1] ?? [0, 0]
}

/** A piece of the way, in seconds. `step` is the line below the picture that belongs to it. */
type Leg = { does: "walk" | "press" | "ride" | "arrive"; step: number; lasts: number; path: readonly Spot[] }

function legsOf({ steps, lift }: WayUp): Leg[] {
  const legs: Leg[] = []
  let here: Spot = steps[0]?.path[0] ?? [0, 0]
  steps.forEach(({ path, seconds }, step) => {
    const last = legs[legs.length - 1]
    if (path.length) {
      if (last?.does === "ride") legs.push({ does: "walk", step, lasts: GETTING_OUT, path: path.slice(0, 1) })
      legs.push({ does: "walk", step, lasts: seconds, path })
      here = path[path.length - 1] ?? here
    } else if (lift) {
      const up: Spot = [here[0], here[1] - lift.rises]
      legs.push({ does: "press", step, lasts: PRESSING, path: [here] })
      legs.push({ does: "ride", step, lasts: seconds, path: [here, up] })
    }
  })
  return [...legs, { does: "arrive", step: steps.length - 1, lasts: THERE, path: [here] }]
}

/** Everything about a way that stays the same while someone walks it. */
function planOf(way: WayUp) {
  const legs = legsOf(way)
  const lasts = legs.reduce((sum, leg) => sum + leg.lasts, 0)
  // The parts of the picture that are lit one at a time, and the steps that belong to each. The ride belongs to the next.
  const rooms: { box: Box | null; steps: number[]; afterLift: boolean }[] = []
  way.steps.forEach(({ path, room }: Step, step) => {
    if (!path.length) return
    const same = rooms.find(({ box }) => String(box) === String(room))
    if (same) same.steps.push(step)
    else rooms.push({ box: room, steps: [step], afterLift: way.steps[step - 1]?.path.length === 0 })
  })
  const starts = way.steps.map((_, step) => {
    const first = legs.findIndex((leg) => leg.step === step)
    return legs.slice(0, first).reduce((sum, leg) => sum + leg.lasts, 0)
  })
  // The whole way as a row of dots, each with the leg it is on and how far along it.
  const dots = legs.flatMap(({ path, does, step }, leg) => {
    const many = Math.round(long(path) / 20)
    const room = does === "ride" ? step + 1 : step
    return Array.from({ length: many }, (_, dot) => {
      const part = (dot + 0.5) / many
      return { leg, room, part, spot: along(path, part * long(path)) }
    })
  })
  return { legs, lasts, rooms, starts, dots }
}

function walkAt(legs: readonly Leg[], seconds: number) {
  let since = seconds
  for (const [leg, { lasts, path }] of legs.entries()) {
    if (since < lasts || leg === legs.length - 1)
      return { leg, part: Math.min(1, since / lasts), since, spot: along(path, smooth(0, lasts, since) * long(path)) }
    since -= lasts
  }
  return { leg: 0, part: 0, since: 0, spot: [0, 0] as Spot }
}

const BUTTON = { size: 122, apart: 142 }

const blue = (light: number) => `rgb(${BLUE.join(" ")} / ${light})`
const green = (light: number) => `rgb(64 222 128 / ${light})`
const white = (light: number) => `rgb(250 250 250 / ${light})`

type Pen = CanvasRenderingContext2D
function dot(pen: Pen, [x, y]: readonly [number, number], size: number, color: string) {
  pen.fillStyle = color
  pen.beginPath()
  pen.arc(x, y, size, 0, 7)
  pen.fill()
}
function outline(pen: Pen, spots: readonly Spot[]) {
  spots.forEach((spot, index) => (index ? pen.lineTo(...spot) : pen.moveTo(...spot)))
  pen.closePath()
}

/** The lift, `up` pixels above the street floor, with its far doors part way open. */
function hangLift(pen: Pen, picture: ImageBitmap, { picture: box, at, doors }: Lift, up: number, open: number) {
  const [left, top, right, bottom] = box
  const [hingeBottom, hingeTop, handleTop, handleBottom] = doors
  const opened = (from: Spot, to: Spot): Spot => [
    from[0] + (to[0] - from[0]) * open,
    from[1] + (to[1] - from[1]) * open,
  ]
  pen.save()
  pen.translate(0, -up)
  pen.beginPath()
  pen.rect(0, up, picture.width, picture.height)
  if (open > 0) outline(pen, [hingeBottom, hingeTop, opened(hingeTop, handleTop), opened(hingeBottom, handleBottom)])
  pen.clip("evenodd")
  pen.drawImage(picture, left, top, right - left, bottom - top, ...at, right - left, bottom - top)
  pen.restore()
}

type Look = { color: (light: number) => string; line: number; fill: number; word: string }

/** A lift button, and the same one again at the floor it goes to. */
function button(pen: Pen, name: string, [x, y]: readonly [number, number], size: number, look: Look) {
  pen.beginPath()
  pen.roundRect(x - size / 2, y - size / 2, size, size, size * 0.21)
  pen.fillStyle = look.color(look.fill)
  pen.fill()
  pen.lineWidth = 2.5
  pen.strokeStyle = look.color(look.line)
  pen.stroke()
  pen.textAlign = "center"
  pen.textBaseline = "middle"
  pen.font = `600 ${size * 0.47}px ${getComputedStyle(pen.canvas).fontFamily}`
  pen.fillStyle = look.word
  pen.fillText(name, x, y + size * 0.03)
}

const called = (light: number): Look => ({ color: blue, line: 1, fill: 0.7 + 0.3 * light, word: "#0a0a0a" })

/** The right one is always blue. The rest only shows where it sits. `light` is 1 while it is time to press it. */
function buttons(pen: Pen, lift: Lift, light: number, pressed: number, seconds: number) {
  let right: Spot = lift.panel
  lift.buttons.forEach((names, row) =>
    names.forEach((name, col) => {
      const at: Spot = [lift.panel[0] + col * BUTTON.apart, lift.panel[1] + row * BUTTON.apart]
      if (name === lift.press) return (right = at)
      const seen = (0.25 + 0.2 * light) * (row ? 1 : 0.5)
      const start = name === lift.start // where you get in, so it is easy to take the wrong one
      const line = start ? 0.35 + 0.55 * light : seen * 0.8
      button(pen, name, at, BUTTON.size, { color: start ? green : white, line, fill: 0, word: white(seen) })
    })
  )
  const [x, y] = right
  for (const wave of [0, 0.5]) {
    const out = (seconds * 0.8 + wave) % 1
    const size = BUTTON.size + 56 * out
    pen.beginPath()
    pen.roundRect(x - size / 2, y - size / 2, size, size, size * 0.21)
    pen.lineWidth = 4
    pen.strokeStyle = blue(light * (1 - out) ** 1.5)
    pen.stroke()
  }
  button(pen, lift.press, right, BUTTON.size * (1 - 0.1 * pressed), called(light))
}

type Pictures = { lit: ImageBitmap; dark: OffscreenCanvas }

/** The painting, and the same in the dark to lay over it. */
function inTheDark(lit: ImageBitmap): Pictures {
  const dark = new OffscreenCanvas(lit.width, lit.height)
  const pen = dark.getContext("2d")
  if (pen) {
    pen.drawImage(lit, 0, 0)
    pen.globalCompositeOperation = "source-in"
    pen.fillStyle = "#0a0a0a"
    pen.fillRect(0, 0, lit.width, lit.height)
  }
  return { lit, dark }
}

/** Your own door, at the end. */
function lightUp(pen: Pen, leaf: readonly Spot[], light: number) {
  pen.beginPath()
  outline(pen, leaf)
  pen.fillStyle = blue(light * (0.26 + 0.1 * Math.sin(clock() * 2.4)))
  pen.fill()
  pen.setLineDash([0, 13])
  pen.lineCap = "round"
  pen.lineWidth = 5.5
  pen.strokeStyle = blue(light)
  pen.stroke()
  pen.setLineDash([])
}

const calm = window.matchMedia("(prefers-reduced-motion: reduce)")

/** From the street door up to the flat, in one picture. It starts over when it comes on. Tap a line to see that part again. */
export function Way({ way, on }: { way: WayUp; on: boolean }) {
  const [pictures, setPictures] = useState<Pictures | null>(null)
  const [step, setStep] = useState(0)
  const began = useRef(clock())
  const eased = useRef<Record<string, number>>({ room0: 1 }) // everything that comes and goes slowly
  const plan = useMemo(() => planOf(way), [way])
  useEffect(
    () =>
      void door.painting("way").then(
        (lit) => setPictures(inTheDark(lit)),
        () => {}
      ),
    []
  )

  useEffect(() => {
    if (on) began.current = clock()
  }, [on])

  const draw = useCallback(
    (pen: Pen, wide: number, high: number, _seconds: number, passed: number) => {
      if (!pictures) return false
      const { legs, lasts, rooms, dots } = plan
      const { lift } = way
      if (clock() - began.current > lasts) began.current += lasts
      const seconds = calm.matches ? lasts - AWAY - 0.1 : clock() - began.current
      const { leg, part, since, spot } = walkAt(legs, seconds)
      const { step: now, does, path } = legs[leg] ?? { step: 0, does: "walk", path: [spot] }
      setStep(now)

      const towards = (what: string, goal: number, slow: number) => {
        const was = eased.current[what] ?? 0
        return (eased.current[what] = was + (goal - was) * (calm.matches ? 1 : 1 - Math.exp(-passed / slow)))
      }
      const lights = rooms.map(({ steps }, room) =>
        towards(`room${room}`, calm.matches || steps.includes(now) ? 1 : 0, 0.3)
      )
      const inHand = towards("buttons", calm.matches || does === "press" || does === "ride" ? 1 : 0, 0.2)
      const there = towards("there", does === "arrive" ? 1 : 0, 0.25)
      const rode = legs.slice(0, leg).some((one) => one.does === "ride")
      const open = towards("open", rode && (does !== "arrive" || since < 0.4) ? 1 : 0, 0.12)
      // The lift takes the walker up, and goes down again by itself.
      const rises = lift?.rises ?? 0
      const floor = path[0]?.[1] ?? 0
      const height =
        does === "ride" ? floor - spot[1] : does === "arrive" ? rises * (1 - smooth(1, 3, since)) : rode ? rises : 0
      const up = towards("up", height, 0.05)
      const walker = calm.matches ? 1 : smooth(0, 0.3, seconds) * (1 - smooth(lasts - AWAY, lasts - 0.2, seconds))

      const { lit, dark } = pictures
      const scale = Math.min(wide / lit.width, high / lit.height)
      pen.translate((wide - lit.width * scale) / 2, (high - lit.height * scale) / 2)
      pen.scale(scale, scale)
      const paint = (box: Box | null, light: number) => {
        const [left, top, right, bottom] = box ?? [0, 0, lit.width, lit.height]
        const place = [left, top, right - left, bottom - top] as const
        pen.drawImage(lit, ...place, ...place)
        pen.globalAlpha = 0.62 * (1 - light)
        pen.drawImage(dark, ...place, ...place)
        pen.globalAlpha = 1
      }
      const [x, y] = does === "ride" ? [spot[0], floor - up] : spot
      // Whoever walks is a light on the floor.
      const someone = (light: number) => {
        pen.save()
        pen.translate(x, y)
        pen.scale(1, 0.56)
        const glow = pen.createRadialGradient(0, 0, 0, 0, 0, 62)
        glow.addColorStop(0, blue(0.9 * light))
        glow.addColorStop(0.3, blue(0.5 * light))
        glow.addColorStop(1, blue(0))
        pen.fillStyle = glow
        pen.fillRect(-62, -62, 124, 124)
        dot(pen, [0, 0], 11, white(light))
        pen.restore()
      }
      const end = path[path.length - 1] ?? spot
      const inShaft = does === "press" || does === "ride" || (legs[leg + 1]?.does === "press" && far(spot, end) < 56)

      // From the back to the front: the last room, the lift in its shaft, then the first.
      rooms.toReversed().forEach(({ box, steps, afterLift }, back) => {
        paint(box, lights[rooms.length - 1 - back] ?? 1)
        if (!back && there > 0.01) lightUp(pen, way.door, there)
        for (const { leg: on, room, part: where, spot: place } of dots) {
          if (!steps.includes(room)) continue
          const behind = on < leg || (on === leg && where < smooth(0, 1, part)) ? 1 : 0
          const light = 0.3 + (0.55 * behind + 0.6 * Math.exp(-far(place, spot) / 44) * behind) * walker
          dot(pen, place, 3.2 + 3.6 * Math.min(1, light), blue(Math.min(1, light)))
        }
        if (!lift || !afterLift) return
        hangLift(pen, lit, lift, up, open)
        if (inShaft) someone(walker)
      })
      someone(inShaft ? 0.45 * walker : walker)
      if (lift) {
        const pressed = does === "press" ? smooth(0.75, 0.85, part) : does === "ride" ? 1 : 0
        buttons(pen, lift, inHand, pressed * inHand, clock())
        button(pen, lift.press, lift.sign, 72, called(Math.min(1, inHand + (lights[lights.length - 1] ?? 0))))
      }
      return on && !calm.matches
    },
    [pictures, on, plan, way]
  )

  return (
    <div className="[container-type:size] flex min-h-0 flex-1 flex-col">
      <canvas
        ref={useDrawing(draw, 0)}
        aria-hidden
        className={cn(
          "-mx-4 min-h-0 w-[calc(100%+2rem)] flex-1 transition-opacity duration-700",
          !pictures && "opacity-0"
        )}
      />
      <ol className="mt-3 grid gap-3 [@media(max-height:640px)]:gap-1.5">
        {way.steps.map(({ what, how }, index) => (
          <li key={what} className={cn(index !== step && "[@container(max-height:400px)]:hidden")}>
            <button
              type="button"
              aria-current={index === step ? "step" : undefined}
              onClick={() => (began.current = clock() - (plan.starts[index] ?? 0))}
              className="block w-full cursor-pointer text-left opacity-60 transition-opacity duration-500 aria-[current=step]:opacity-100 motion-reduce:opacity-100"
            >
              <span className="block text-base/6 font-semibold">{what}</span>
              <span className="block text-xs/5 text-muted-foreground">{how}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function WayScreen(props: { way: WayUp; on: boolean }) {
  return (
    <main className="flex h-full flex-col p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-3">
      <ScreenHeader title="Way up" line={props.way.floor} />
      <Way {...props} />
    </main>
  )
}
