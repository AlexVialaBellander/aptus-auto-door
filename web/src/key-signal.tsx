import { cn } from "cn"
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react"

import { useDrawing } from "@/dots"
import { feel } from "@/lib/feel"
import { MARKS } from "@/lib/time"
import { chanceAt, LIGHTS } from "@/light"

const HIGH = 84 // pixels, a key
const ROWS = 13 // of characters in it
const SLIM = 0.6 // how wide a character is, against how high
const DEAD_SIZE = 1.5 // a dead key is alone on its page, so its characters are bigger
const LEAST = 0.1 // a key that still works always shows this much
const FORMING = 0.9 // seconds
const NO = 1.6 // seconds a dead key takes to say no
const EASE = 0.12 // seconds: how slowly a character follows its light
const WEIGHTS = [
  { font: 300, from: 0 },
  { font: 500, from: 0.3 },
  { font: 800, from: 0.62 },
] as const
// Where light runs out it thins into fewer characters, as in a print, before it is gone.
const THIN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((order) => 0.02 + order * 0.0125)
const calm = window.matchMedia("(prefers-reduced-motion: reduce)")

const SEED = 1268 // any number works; with this one everybody at home gets another light

/** Always the same numbers, 0 to 1, for the same name. */
function numbersFrom(name: string): () => number {
  let mixed = SEED
  for (const letter of name.trim().toLowerCase()) mixed = Math.imul(mixed ^ letter.charCodeAt(0), 16777619)
  return () => {
    mixed = Math.imul(mixed ^ (mixed >>> 15), 2246822507)
    mixed = Math.imul(mixed ^ (mixed >>> 13), 3266489909)
    mixed ^= mixed >>> 16
    return (mixed >>> 0) / 2 ** 32
  }
}

type Cell = { light: number; when: number }
type Picture = {
  name: string
  cols: number
  rows: number
  from: number
  cells: Cell[]
  shown: Float32Array
  glow: OffscreenCanvas
}

const LOOKS = [0.2, 0.5, 0.8].flatMap((down) => [[0.25, down] as const, [0.75, down] as const])

/** The key's own light, worked out once for every character. Below the first strip it lies mirrored, as in water. */
function pictureOf(name: string, cols: number, rows: number): Picture {
  const next = numbersFrom(name)
  const lightAt = (LIGHTS[Math.floor(next() * LIGHTS.length)] ?? LIGHTS[0])(next)
  const [start, way] = [next() * 2 * Math.PI, next() < 0.5 ? -1 : 1] // its own rhythm
  const cells = Array.from({ length: cols * rows }, (_, index) => {
    const [col, row] = [index % cols, Math.floor(index / cols)]
    let [light, when] = [0, 0]
    for (const [right, down] of LOOKS) {
      const fold = ((row + down) / ROWS) % 2
      const [much, at] = lightAt(((col + right) * SLIM) / ROWS, fold > 1 ? 2 - fold : fold)
      light += Math.min(1.4, much) / LOOKS.length
      when = at
    }
    return { light, when: start + way * when }
  })
  const glow = new OffscreenCanvas(Math.max(1, cols), Math.max(1, rows))
  return { name, cols, rows, from: Math.floor(next() * 999), cells, shown: new Float32Array(cells.length), glow }
}

/** Uneven, so the end of a key wears off instead of being cut. */
const frayed = (col: number, row: number) => (chanceAt(col, row) - 0.5) * 12

/**
 * A key as code in the dark, lit by its own light, another for every name. It runs out with the key: `at` 0 is an
 * hour, 1 forever, and where it ends it glows. `forming` lets it grow once. `dead` turns it red: it still moves, and says no when it is touched.
 */
export function KeySignal(props: {
  name: string
  at: number
  forming?: boolean
  dead?: { touched: { x: number; y: number; since: number } | null }
  className?: string
}) {
  const { name, at, forming = false, dead } = props
  const touched = dead?.touched
  const isDead = dead !== undefined
  const kept = useRef<Picture>(null)
  const draw = useCallback(
    (pen: CanvasRenderingContext2D, wide: number, high: number, since: number, passed: number) => {
      const now = performance.now() / 1000
      const seconds = calm.matches ? 0 : now
      const tall = (HIGH / ROWS) * (isDead ? DEAD_SIZE : 1)
      const [cols, rows] = [Math.floor(wide / tall / SLIM), Math.round(high / tall)]
      if (!cols || !rows) return false
      let picture = kept.current
      const fresh = picture?.cols !== cols || picture.rows !== rows
      if (!picture || fresh || picture.name !== name) {
        const next = pictureOf(name, cols, rows)
        // Another name: the light moves over from the last one.
        if (picture && !fresh) next.shown = picture.shown
        kept.current = picture = next
      }
      const { cells, shown, glow, from } = picture
      const follow = fresh ? 1 : 1 - Math.exp(-passed / EASE)
      const reach = (LEAST + (1 - LEAST) * at) * cols * (forming && !calm.matches ? Math.min(1, since / FORMING) : 1)
      const saying = touched ? now - touched.since : NO
      const color = isDead ? [255, 77, 66] : [250, 250, 250]
      const haze = new ImageData(cols, rows)
      const letters: { weight: number; bright: number; text: string; x: number; y: number }[] = []
      let hurry = false

      for (const [index, { light: most, when }] of cells.entries()) {
        const [col, row] = [index % cols, Math.floor(index / cols)]
        const [x, y] = [((col + 0.5) * wide) / cols, ((row + 0.5) * high) / rows]
        const left = at < 1 && !isDead ? reach - (col + 0.5 - frayed(col, row)) : 99 // characters, until the end
        const over = left <= 0
        const turn = (when - seconds * 1.1) / (2 * Math.PI)
        const beat = 0.5 + 0.5 * Math.sin(turn * 2 * Math.PI)
        const goal = over ? 0 : Math.min(1, most * (0.62 + 0.5 * beat * beat) + 0.75 * Math.exp(-left / 2.5))
        const gap = goal - (shown[index] ?? 0)
        if (Math.abs(gap) > 0.2) hurry = true
        const light = (shown[index] = goal - gap * (1 - follow))
        haze.data.set([...color, 255 * light ** 1.5 * 0.5], index * 4)
        if (over && light < 0.1) {
          if ((col + row) % 2 === 0) letters.push({ weight: 0, bright: 0.2, text: "·", x, y })
          continue
        }
        const no = touched ? refusal(Math.hypot(x - touched.x, y - touched.y), saying) : 0
        const bright = Math.min(1, 0.1 + 1.1 * light ** 1.25 + no)
        if (no < 0.02 && light < (THIN[(row % 4) * 4 + (col % 4)] ?? 0)) continue
        // Every time its light has gone out, a character comes back as another one.
        const code = Math.floor(chanceAt(col + from + Math.floor(turn + 0.25) * 13, row) * 16)
        const sign = light < 0.07 ? "·" : light < 0.13 ? ":" : code.toString(16).toUpperCase()
        letters.push({
          weight: light + no > WEIGHTS[2].from ? 2 : light + no > WEIGHTS[1].from ? 1 : 0,
          bright,
          text: no > 0.12 ? (DENIED[(col + row * 3) % DENIED.length] ?? "") : sign,
          x: x + no * 5 * Math.sin(saying * 50 + row * 1.7),
          y,
        })
      }

      glow.getContext("2d")?.putImageData(haze, 0, 0)
      pen.globalAlpha = 1
      pen.imageSmoothingQuality = "high"
      pen.drawImage(glow, 0, 0, wide, high)
      pen.textAlign = "center"
      pen.textBaseline = "middle"
      pen.fillStyle = `rgb(${color.join(" ")})`
      const { fontFamily } = getComputedStyle(pen.canvas)
      for (const [weight, { font }] of WEIGHTS.entries()) {
        pen.font = `${font} ${tall}px ${fontFamily}` // slow to set, so once for each weight
        for (const letter of letters) {
          if (letter.weight !== weight) continue
          pen.globalAlpha = letter.bright
          pen.fillText(letter.text, letter.x, letter.y)
        }
      }
      return hurry || touched != null || (forming && since < FORMING)
    },
    [name, at, forming, isDead, touched]
  )
  // It moves slowly, and a list can hold many.
  return <canvas ref={useDrawing(draw, 12)} aria-hidden className={cn("block h-21 w-full", props.className)} />
}

const DENIED = "DENIED "
/** How loudly a spot this far from the finger says no: a ring runs out, and what it passed fades. */
function refusal(far: number, seconds: number): number {
  const behind = seconds * 620 - far
  if (behind < 0) return 0
  return Math.max(0, 0.25 + 0.75 * Math.exp(-behind / 60)) * Math.min(1, Math.max(0, (NO - seconds) / 0.5))
}

/** A key that has ended. It is still there, but touching it does not help. */
export function DeadKey({ name }: { name: string }) {
  const [touched, setTouched] = useState<{ x: number; y: number; since: number } | null>(null)
  useEffect(() => {
    if (!touched) return
    const over = setTimeout(() => setTouched(null), NO * 1000)
    return () => clearTimeout(over)
  }, [touched])
  const no = ({ clientX, clientY, currentTarget }: MouseEvent<HTMLButtonElement>) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect()
    const byHand = clientX || clientY
    feel("failed")
    setTouched({
      x: byHand ? clientX - left : width / 2,
      y: byHand ? clientY - top : height / 2,
      since: performance.now() / 1000,
    })
  }
  return (
    <button type="button" data-answers aria-label="Try the key" onClick={no} className="block w-full cursor-pointer">
      <KeySignal name={name} at={1} dead={{ touched }} className="h-63" />
      <span role="status" className="sr-only">
        {touched && "Denied"}
      </span>
    </button>
  )
}

/** Drag to where the key should end. On an iPhone a range input only moves by its own thumb, which is invisible here,
 *  so a finger or a mouse is followed here, and the input is there for the arrow keys and VoiceOver. */
export function KeyPicker(props: { name: string; at: number; says: string; onMove: (at: number) => void }) {
  const { at } = props
  const move = (to: number) => {
    const mark = (spot: number) => Math.floor(spot * (MARKS.length - 1) + 1e-9)
    if (mark(to) !== mark(at)) feel("step")
    props.onMove(to)
  }
  const follow = ({ buttons, clientX, currentTarget }: PointerEvent<HTMLDivElement>) => {
    if (buttons !== 1) return
    const { left, width } = currentTarget.getBoundingClientRect()
    move(Math.min(1, Math.max(0, ((clientX - left) / width - LEAST) / (1 - LEAST))))
  }
  return (
    <div
      data-base-ui-swipe-ignore // or the sheet would move with the finger
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event)
      }}
      onPointerMove={follow}
      className="relative cursor-grab touch-none active:cursor-grabbing has-focus-visible:[&_i]:ring-4"
    >
      <KeySignal name={props.name} at={at} />
      <div className="relative mt-3" style={{ marginLeft: `${LEAST * 100}%` }}>
        <span className="absolute inset-x-0 top-2.5 h-px bg-border" />
        <i
          className="relative block size-5 -translate-x-1/2 rounded-full bg-open ring-open/40"
          style={{ marginLeft: `${at * 100}%` }}
        />
        <div className="relative mt-2 h-4 text-xs text-muted-foreground" aria-hidden>
          {MARKS.map((mark, step) => (
            <span
              key={mark}
              className="absolute -translate-x-1/2 last:-translate-x-full"
              style={{ left: `${(step * 100) / (MARKS.length - 1)}%` }}
            >
              {mark}
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={1000}
          step={5}
          value={at * 1000}
          aria-label="How long"
          aria-valuetext={props.says}
          onChange={(event) => move(Number(event.target.value) / 1000)}
          className="pointer-events-none absolute inset-x-0 top-0 h-5 w-full opacity-0"
        />
      </div>
    </div>
  )
}
