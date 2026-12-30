import { cn } from "cn"
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react"

import { BLUE, GREEN, mixColor, useDrawing, WHITE } from "@/dots"
import { framing, Street } from "@/entry"
import { smooth } from "@/light"
import faces from "./faces.json"
import { WEATHERS } from "./pretend"

export const calm = window.matchMedia("(prefers-reduced-motion: reduce)")
const FRAME = "relative mx-6 h-(--stage) overflow-hidden rounded-3xl border wide:mr-[6vw] wide:ml-0"

/** Comes in as a ring of dots, once, when it is first seen. */
function Seen({ className, children }: { className?: string; children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!at.current) return
    const watcher = new IntersectionObserver((all) => all.some((one) => one.isIntersecting) && setSeen(true), {
      threshold: 0.25,
    })
    watcher.observe(at.current)
    return () => watcher.disconnect()
  }, [])
  return (
    <div ref={at} className={className}>
      <div data-on={seen || undefined} className="iris absolute inset-0">
        {children}
      </div>
    </div>
  )
}

/** One of the paintings, cut the same way as the living one, so they lie on top of each other. */
function Painting({ src }: { src: string }) {
  const picture = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const around = picture.current?.parentElement
    if (!around) return
    const fit = () => {
      const { left, top, width, height } = framing(around.clientWidth, around.clientHeight)
      Object.assign(picture.current?.style ?? {}, {
        left: `${(-left / width) * 100}%`,
        top: `${(-top / height) * 100}%`,
        width: `${100 / width}%`,
        height: `${100 / height}%`,
      })
    }
    const resized = new ResizeObserver(fit)
    resized.observe(around)
    return () => resized.disconnect()
  }, [])
  return <img ref={picture} src={src} alt="" loading="lazy" draggable={false} className="absolute max-w-none" />
}

const ALL = Object.values(WEATHERS)

/** The same house, one strip for each weather. Pressed, a strip is the whole house, and it snows or rains there. */
export function Weathers() {
  const [over, setOver] = useState<number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const wide = ALL.map((_, one): number => (open === null ? (one === over ? 1.6 : 1) : one === open ? 1 : 0))
  const all = wide.reduce((sum, one) => sum + one, 0)
  const starts = wide.map((_, one) => wide.slice(0, one).reduce((sum, before) => sum + before, 0) / all)
  const scene = open === null ? undefined : ALL[open]
  return (
    <Seen className={FRAME}>
      {ALL.map(({ painting, weather }, one) => {
        const [left, right] = [starts[one] ?? 0, 1 - (starts[one + 1] ?? 1)]
        return (
          <button
            key={painting}
            type="button"
            aria-label={weather}
            aria-pressed={one === open}
            onPointerEnter={({ pointerType }) => pointerType === "mouse" && setOver(one)}
            onPointerLeave={() => setOver(null)}
            onClick={() => setOpen(one === open ? null : one)}
            style={{ clipPath: `inset(0 ${right * 100}% 0 ${left * 100}%)` }}
            className="absolute inset-0 cursor-pointer transition-[clip-path] duration-700 ease-in-out"
          >
            <Painting src={`home/${painting}.webp`} />
          </button>
        )
      })}
      <div
        className={cn("pointer-events-none absolute inset-0 transition-opacity duration-300", !scene && "opacity-0")}
      >
        {scene && <Street scene={scene} swing={null} />}
      </div>
    </Seen>
  )
}

/** Two pictures on top of each other, and a line to drag between them. It moves by itself until someone does. */
export function Compare({ under, over }: { under: string; over: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [taken, setTaken] = useState(false)
  const put = useCallback((at: number) => box.current?.style.setProperty("--at", `${at * 100}%`), [])
  useEffect(() => {
    if (taken || calm.matches) return
    let frame = 0
    const sway = (time: number) => {
      put(0.5 + 0.22 * Math.sin(time / 1600))
      frame = requestAnimationFrame(sway)
    }
    frame = requestAnimationFrame(sway)
    return () => cancelAnimationFrame(frame)
  }, [taken, put])
  const follow = ({ buttons, clientX, currentTarget }: PointerEvent<HTMLDivElement>) => {
    if (!buttons) return
    setTaken(true)
    const { left, width } = currentTarget.getBoundingClientRect()
    put(Math.min(1, Math.max(0, (clientX - left) / width)))
  }
  const alive = under === "snow"
  const picture = (src: string) =>
    alive ? (
      <Painting src={src} />
    ) : (
      <img src={src} alt="" loading="lazy" draggable={false} className="size-full object-contain p-6" />
    )
  return (
    <Seen className={cn(FRAME, !alive && "wide:aspect-auto wide:h-(--stage) aspect-square h-auto")}>
      <div
        ref={box}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          follow(event)
        }}
        onPointerMove={follow}
        className="absolute inset-0 cursor-ew-resize touch-pan-y [--at:50%] has-focus-visible:[&_i]:ring-4"
      >
        {alive ? <Street scene={WEATHERS.night} swing={null} /> : picture(under)}
        <div className="absolute inset-0 bg-background [clip-path:inset(0_calc(100%-var(--at))_0_0)]">
          {picture(over)}
        </div>
        <div className="absolute inset-y-0 left-(--at) w-px bg-foreground/60">
          <i className="absolute top-1/2 left-1/2 size-7 -translate-1/2 rounded-full bg-open ring-open/40" />
        </div>
        <input
          type="range"
          aria-label="How much of each"
          onChange={({ target }) => {
            setTaken(true)
            put(Number(target.value) / 100)
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 opacity-0"
        />
      </div>
    </Seen>
  )
}

const COLS = 32
const ROWS = faces.photo.length / COLS
const [COUNTING, RESTING] = [3.2, 5] // seconds

/** What the model on the computer at home really answered for these pictures. */
export function Numbers() {
  return (
    <div className="wide:h-(--stage) wide:max-w-[min(48rem,90svh)] wide:gap-10 wide:px-0 wide:pr-[6vw] grid max-w-3xl content-center gap-6 px-6">
      <Row picture="people/maja-0.jpg" name="Photo of Maja" numbers={faces.photo} />
      <Row picture="people/maja.jpg" name="Maja rings" numbers={faces.maja} />
      <Row picture="people/courier.jpg" name="A courier rings" numbers={faces.courier} />
    </div>
  )
}

/** Its dots are the numbers. Green where the photo has nearly the same one, and those are what the score is made of. */
function Row({ picture, name, numbers }: { picture: string; name: string; numbers: number[] }) {
  const score = useRef<HTMLSpanElement>(null)
  const saved = numbers === faces.photo
  const canvas = useDrawing(
    useCallback(
      (pen, wide, high, seconds) => {
        const gap = wide / COLS
        const now = calm.matches ? COUNTING : seconds % (COUNTING + RESTING)
        const front = (now / COUNTING) * (COLS + 4) - 2
        let sum = 0
        numbers.forEach((number, index) => {
          const [x, y] = [index % COLS, Math.floor(index / COLS)]
          const same = number * (faces.photo[index] ?? 0)
          const passed = smooth(0, 2, front - x)
          if (front > x) sum += same
          const strong = Math.min(1, Math.abs(number) * 9)
          const agrees = saved ? 0 : smooth(0.0002, 0.003, same) * passed
          const light = Math.min(
            1,
            strong * (saved ? 1 : 1 - 0.65 * passed * (1 - agrees)) + 0.5 * Math.exp(-((front - x) ** 2))
          )
          pen.fillStyle = `rgb(${mixColor(saved ? BLUE : WHITE, GREEN, agrees).join(" ")} / ${0.1 + 0.9 * light})`
          pen.beginPath()
          pen.arc((x + 0.5) * gap, (y + 0.5) * (high / ROWS), (0.8 + 1.7 * light) * (gap / 8), 0, 7)
          pen.fill()
        })
        if (score.current) score.current.textContent = saved ? "" : Math.max(0, sum).toFixed(2)
        return false
      },
      [numbers, saved]
    ),
    30
  )
  return (
    <div className="grid grid-cols-[4.5rem_1fr_4rem] items-center gap-4 md:grid-cols-[8rem_1fr_7rem] md:gap-8">
      <img src={picture} alt="" loading="lazy" className="aspect-4/5 w-full rounded-2xl object-cover" />
      <canvas ref={canvas} aria-hidden className="block aspect-2/1 w-full" />
      <div>
        <span ref={score} className="block min-h-8 text-xl/8 font-semibold tabular-nums md:min-h-12 md:text-4xl/12" />
        <span className="block text-xs/4 text-foreground/75 md:text-sm/5">{name}</span>
      </div>
    </div>
  )
}
