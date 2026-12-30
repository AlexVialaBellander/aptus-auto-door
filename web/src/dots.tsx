import { cn } from "cn"
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react"

import { HAS_SWITCH } from "@/lib/feel"
import { smooth } from "@/light"

type Color = readonly [red: number, green: number, blue: number]
export const WHITE: Color = [250, 250, 250]
/** What you can touch, or what is happening now. */
export const BLUE: Color = [86, 140, 255]
/** The door is unlocked, like the light on the real intercom. */
export const GREEN: Color = [64, 222, 128]
/** What can't be undone. */
const RED: Color = [255, 77, 66]

/** How bright a dot is, 0 to 1, and its colour. */
export type Dot = readonly [light: number, color?: Color]
export type Paint = (x: number, y: number, cols: number, rows: number) => Dot | null

const GAP = 8
const EDGE = 3 // from a round corner to the nearest dot, so none is cut
export const clock = () => performance.now() / 1000

/** `passed` is the seconds since the last time. It answers true to be drawn again right away. */
type Draw = (pen: CanvasRenderingContext2D, wide: number, high: number, seconds: number, passed: number) => boolean

/** Keeps a canvas sharp at any size, and redraws it at least `fps` times a second. */
export function useDrawing(draw: Draw, fps: number) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const at = canvas.current
    const pen = at?.getContext("2d")
    if (!at || !pen) return
    const started = performance.now()
    let [frame, drawn, hurry] = [0, started, true]
    const once = () => {
      const { clientWidth: wide, clientHeight: high } = at
      const sharp = window.devicePixelRatio
      if (at.width !== Math.round(wide * sharp) || at.height !== Math.round(high * sharp)) {
        at.width = Math.round(wide * sharp)
        at.height = Math.round(high * sharp)
      }
      pen.setTransform(sharp, 0, 0, sharp, 0, 0)
      pen.clearRect(0, 0, wide, high)
      const now = performance.now()
      hurry = draw(pen, wide, high, (now - started) / 1000, (now - drawn) / 1000)
      drawn = now
    }
    const keepDrawing = () => {
      const { top, bottom } = at.getBoundingClientRect()
      const seen = bottom > 0 && top < window.innerHeight
      if (seen && (hurry || performance.now() - drawn > 1000 / fps - 4)) once()
      if (hurry || fps) frame = requestAnimationFrame(keepDrawing)
    }
    keepDrawing()
    const resized = new ResizeObserver(once)
    resized.observe(at)
    return () => {
      cancelAnimationFrame(frame)
      resized.disconnect()
    }
  }, [draw, fps])
  return canvas
}

const EASE = 0.07 // seconds: how slowly a dot follows what it should be
const VALUES = 5 // for every dot: is it there, its light, and its colour

/** A field of dots, right up to the edges. Corners are round when the canvas has round corners. */
export function Dots({ paint, live, className }: { paint: Paint; live?: () => boolean; className?: string }) {
  const was = useRef({ cols: 0, dots: new Float32Array() })
  const draw = useCallback<Draw>(
    (pen, wide, high, _seconds, passed) => {
      const [cols, rows] = [Math.round(wide / GAP), Math.round(high / GAP)]
      const round = parseFloat(getComputedStyle(pen.canvas).borderTopLeftRadius)
      const fresh = was.current.cols !== cols || was.current.dots.length !== cols * rows * VALUES
      if (fresh) was.current = { cols, dots: new Float32Array(cols * rows * VALUES) }
      const { dots } = was.current
      const follow = fresh ? 1 : 1 - Math.exp(-passed / EASE)
      let moving = false
      const towards = (index: number, goal: number) => {
        const gap = goal - (dots[index] ?? 0)
        if (Math.abs(gap) > 0.01) moving = true
        return (dots[index] = goal - gap * (1 - follow))
      }
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const [left, top] = [((x + 0.5) * wide) / cols, ((y + 0.5) * high) / rows]
          const [aside, above] = [round - Math.min(left, wide - left), round - Math.min(top, high - top)]
          if (aside > 0 && above > 0 && Math.hypot(aside, above) > round - EDGE) continue
          const index = (y * cols + x) * VALUES
          const dot = paint(x, y, cols, rows)
          const there = towards(index, dot ? 1 : 0)
          const light = towards(index + 1, dot ? Math.min(1, dot[0]) : 0)
          const color = (dot?.[1] ?? WHITE).map((part, at) => 255 * towards(index + 2 + at, part / 255))
          if (there < 0.01) continue
          pen.fillStyle = `rgb(${color.join(" ")} / ${there * (0.1 + 0.9 * light)})`
          pen.beginPath()
          pen.arc(left, top, 0.8 + 1.7 * light, 0, 7)
          pen.fill()
        }
      }
      return moving || live?.() === true
    },
    [paint, live]
  )
  return <canvas ref={useDrawing(draw, 0)} aria-hidden className={cn("block w-full", className)} />
}

const wave = (turn: number) => 0.5 + 0.5 * Math.sin(turn)
const mix = (from: number, to: number, part: number) => from + (to - from) * part
export const mixColor = (from: Color, to: Color, part: number): Color => [
  mix(from[0], to[0], part),
  mix(from[1], to[1], part),
  mix(from[2], to[2], part),
]
const fromMiddle = (x: number, y: number, cols: number, rows: number) =>
  Math.hypot(x - (cols - 1) / 2, (y - (rows - 1) / 2) * 1.6)

export type Pressed = "idle" | "sure" | "busy" | "done" | "filling" | "draining"
type Now = { seconds: number; since: number; part: number; tone: Color }
const REST = 0.12

/**
 * What the dots do. `since` is the seconds since it began and `part` how much of its time has gone, 0 to 1. Every wave
 * runs on `seconds`, one clock for all of them, so one can turn into the next without a jump.
 */
const MOVES: Record<Pressed, (now: Now) => Paint> = {
  idle: () => () => [REST],
  // Waits for a second tap, and gives up when it has run out.
  sure:
    ({ seconds, part, tone }) =>
    (x, y, cols) => {
      const left = (1 - part) * (cols + 2) - x
      return [REST + (0.45 + 0.4 * wave(x * 0.3 + y * 0.6 - seconds * 5)) * smooth(-1, 2, left), tone]
    },
  // Rings keep going out until there is an answer.
  busy:
    ({ seconds, tone }) =>
    (x, y, cols, rows) => {
      const ring = Math.cos(fromMiddle(x, y, cols, rows) * 0.42 - seconds * 7)
      return [REST + 0.88 * Math.max(0, ring) ** 3, tone]
    },
  // The same rings turn green and start to spin, out over the edge.
  done:
    ({ seconds, since }) =>
    (x, y, cols, rows) => {
      const far = fromMiddle(x, y, cols, rows)
      const angle = Math.atan2((y - (rows - 1) / 2) * 1.6, x - (cols - 1) / 2)
      const arms = Math.cos(far * 0.3 - seconds * 7 + angle * 2)
      const front = Math.exp(-(((far - since * 46) / 5) ** 2))
      return [0.34 + 0.66 * Math.max(0, arms) ** 2 + 0.6 * front, GREEN]
    },
  // Fills up while the door moves. The green cools to white on the way.
  filling:
    ({ seconds, since, part }) =>
    (x, y, cols) => {
      const afterglow = REST + 0.3 * Math.exp(-since / 0.9)
      const left = part * (cols + 4) - x - 1.5 * Math.sin(y * 1.1 + seconds * 3)
      const inside =
        0.35 + 0.5 * wave(x * 0.42 - seconds * 7 + Math.sin(y * 0.9) * 0.6) ** 2 + 0.5 * Math.exp(-Math.abs(left) * 0.6)
      return [mix(afterglow, inside, smooth(-2.5, 1, left)), mixColor(GREEN, WHITE, smooth(0.1, 0.9, part))]
    },
  // Runs out while the door waits, still breathing.
  draining:
    ({ seconds, part }) =>
    (x, y, cols) => {
      const left = (1 - part) * (cols + 2) - x
      const breath = 0.7 + 0.25 * wave(x * 0.42 - seconds * 3 + Math.sin(y * 0.9) * 0.6)
      return [mix(REST, breath, smooth(-2, 1.5, left))]
    },
}

const BLEND = 0.5 // seconds one state takes to turn into the next, from the middle out
type Move = { state: Pressed; lasts: number; tone: Color; began: number }
type Pointer = { on: boolean; at: number; x: number; y: number }

const play = ({ state, lasts, tone, began }: Move, seconds: number) =>
  MOVES[state]({ seconds, since: seconds - began, part: Math.min(1, (seconds - began) / lasts), tone })

/** The one button. Its dots move while it works, so it can't be pressed twice. */
export function DotButton(props: {
  state?: Pressed
  lasts?: number // seconds until the dots are all lit, or have run out
  label?: string
  onClick?: () => void
  danger?: boolean // can't be undone
  bad?: boolean // what it says is bad news
  children: string
}) {
  const { state = "idle", lasts = 1, danger = false } = props
  const tone = danger ? RED : BLUE
  const button = useRef<HTMLButtonElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const pointer = useRef<Pointer>({ on: false, at: -9, x: 0, y: 0 })
  const moves = useRef<{ last: Move; next: Move }>(null)
  const [touched, setTouched] = useState(false)
  const [wide, setWide] = useState(0)
  useEffect(() => {
    const at = words.current
    if (!at) return
    const resized = new ResizeObserver(() => setWide(at.offsetWidth))
    resized.observe(at)
    return () => resized.disconnect()
  }, [])
  useLayoutEffect(() => {
    const next: Move = { state, lasts, tone, began: moves.current ? clock() : -9 }
    moves.current = { last: moves.current?.next ?? next, next }
  }, [state, lasts, tone])

  // It starts to draw again when `state` or `touched` changes.
  const live = useCallback(
    () =>
      state !== "idle" || touched || clock() - Math.max(moves.current?.next.began ?? 0, pointer.current.at) < 2 * BLEND,
    [state, touched]
  )
  const paint = useCallback<Paint>(
    (x, y, cols, rows) => {
      // Leaves out the dots behind the words, so none is cut in half.
      const behind = Math.abs(x - (cols - 1) / 2) * GAP < wide / 2 + GAP && Math.abs(y - (rows - 1) / 2) < 2
      if (behind || !moves.current) return null
      const { last, next } = moves.current
      const seconds = clock()
      const turned = smooth(0, BLEND, seconds - next.began - fromMiddle(x, y, cols, rows) * 0.012)
      const [light, color = WHITE] = play(next, seconds)(x, y, cols, rows) ?? [0]
      const [lastLight, lastColor = WHITE] = play(last, seconds)(x, y, cols, rows) ?? [0]

      // Waves run out from under the pointer.
      const { on, at, x: right, y: down } = pointer.current
      const still = smooth(0, 0.35, seconds - at)
      const far = Math.hypot(x - right * cols, (y - down * rows) * 1.2)
      const lift =
        (on ? still : 1 - still) * (0.12 + 0.75 * wave(far * 0.55 - seconds * 6) ** 2 * Math.exp(-far * 0.07))
      const base = mix(lastLight, light, turned)
      const add = lift * (1 - base)
      return [base + add, mixColor(mixColor(lastColor, color, turned), tone, Math.min(1, add * 3))]
    },
    [wide, tone]
  )
  const follow = (on: boolean) => (event: PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    const was = pointer.current
    const [x, y] = [(event.clientX - left) / width, (event.clientY - top) / height]
    pointer.current = { on, at: on === was.on ? was.at : clock(), x: on ? x : was.x, y: on ? y : was.y }
    setTouched(on)
  }
  const release = (event: PointerEvent<HTMLDivElement>) => event.pointerType !== "mouse" && follow(false)(event)
  return (
    <div
      className="group relative shrink-0"
      onPointerEnter={follow(true)}
      onPointerMove={follow(true)}
      onPointerDown={follow(true)}
      onPointerUp={release}
      onPointerCancel={follow(false)}
      onPointerLeave={follow(false)}
    >
      <button
        ref={button}
        type={props.onClick ? "button" : "submit"}
        aria-label={props.label ?? props.children}
        data-state={state}
        onClick={state === "idle" || state === "sure" ? props.onClick : undefined}
        disabled={state === "busy" && !props.onClick}
        className={cn(
          "relative grid h-18 w-full cursor-pointer place-items-center rounded-2xl border transition-colors duration-500",
          danger ? "group-hover:border-destructive/50" : "group-hover:border-open/50"
        )}
      >
        <Dots paint={paint} live={live} className="absolute inset-0 h-full rounded-[inherit]" />
        <span ref={words} role="status" className="relative text-base font-semibold">
          <Melting bad={props.bad}>{props.children}</Melting>
        </span>
      </button>
      {HAS_SWITCH && (
        <input
          type="checkbox"
          {...{ switch: "" }}
          aria-hidden
          tabIndex={-1}
          onClick={() => button.current?.click()}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      )}
    </div>
  )
}

/** Words that melt into the next ones, around their middle or from the left. */
export function Melting(props: { children: string; bad?: boolean; left?: boolean }) {
  const { children, bad = false, left = false } = props
  const [now, setNow] = useState({ words: children, bad, last: "", lastBad: false })
  if (now.words !== children) setNow({ words: children, bad, last: now.words, lastBad: now.bad })
  const look = (red: boolean) => cn("col-start-1 row-start-1 duration-500 fill-mode-both", red && "text-destructive")
  return (
    <span className={cn("grid whitespace-nowrap", left ? "justify-items-start" : "place-items-center")}>
      {now.last && (
        <span
          key={`-${now.last}`}
          aria-hidden
          className={cn(look(now.lastBad), "w-0 animate-out overflow-visible blur-out-sm fade-out")}
        >
          <span className={cn("flex", !left && "justify-center")}>{now.last}</span>
        </span>
      )}
      <span key={now.words} className={cn(look(now.bad), now.last && "animate-in blur-in-sm fade-in")}>
        {now.words}
      </span>
    </span>
  )
}
