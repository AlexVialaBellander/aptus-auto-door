import { useEffect, useState } from "react"

const HOUR = 3600
const DAY = 24 * HOUR
const YEAR = 365 * DAY

/** A key's life, drawn on one line: every step is much longer than the one before. */
export const MARKS = ["1h", "1d", "1w", "1m", "1y", "∞"] as const
const STEPS = [HOUR, DAY, 7 * DAY, 30 * DAY, YEAR] as const
const LAST = STEPS.length // the step from a year to forever

/** Where on the line a key with this many seconds left ends, 0 to 1. */
export function place(left: number | null): number {
  if (left === null) return 1
  if (left <= HOUR) return 0
  let step = 0
  while (step < LAST - 2 && left > (STEPS[step + 1] ?? YEAR)) step++
  const [from, to] = [STEPS[step] ?? HOUR, STEPS[step + 1] ?? YEAR]
  return Math.min((step + Math.log(left / from) / Math.log(to / from)) / LAST, (LAST - 1) / LAST)
}

/** The other way: when a key ends if you let go here. Half hours within a day, then whole days. */
export function endAt(at: number, now: number): number | null {
  const step = Math.floor(at * LAST + 1e-9)
  if (at > (LAST - 0.5) / LAST) return null
  const [from, to] = [STEPS[Math.min(step, LAST - 1)] ?? YEAR, STEPS[Math.min(step + 1, LAST - 1)] ?? YEAR]
  const left = from * (to / from) ** Math.min(at * LAST - step, 1)
  if (left < DAY * 0.98) return Math.ceil((now + left) / (HOUR / 2)) * (HOUR / 2)
  return new Date((now + left) * 1000).setHours(24, 0, 0, 0) / 1000
}

/** The last day a key works, as a date input writes it: "2027-03-11". And back, to the midnight that day closes with. */
export const lastDay = (ends: number) => new Date(ends * 1000 - 1).toLocaleDateString("sv-SE")
export const closeOf = (day: string) => new Date(`${day}T00:00`).setHours(24) / 1000

export function timeLeft(ends: number, now: number): string {
  const left = Math.max(0, ends - now)
  if (left >= 2 * DAY) return `${Math.floor(left / DAY)} days`
  const parts = [left / HOUR, (left % HOUR) / 60, left % 60]
  return parts.map((part) => String(Math.floor(part)).padStart(2, "0")).join(":")
}

/** "today", "tomorrow", "Wed 30 Dec". */
function day(date: Date): string {
  const days = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / (DAY * 1000))
  const named = { [-1]: "yesterday", 0: "today", 1: "tomorrow" }[days]
  const shape = Math.abs(days) < 300 ? ({ weekday: "short" } as const) : ({ year: "numeric" } as const)
  return named ?? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...shape }).replace(",", "")
}
const clock = (date: Date) => date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })

/** "today 18:47", "Wed 30 Dec 22:00", and midnight belongs to the day it closes. */
export function when(at: number): string {
  const date = new Date(at * 1000)
  const midnight = new Date(date).setHours(0, 0, 0, 0) === at * 1000
  return midnight ? `${day(new Date(at * 1000 - 1))} 24:00` : `${day(date)} ${clock(date)}`
}

/** Every day with the times on it, in the order they came. */
export function byDay(times: number[]): [day: string, times: string[]][] {
  const days = new Map<string, string[]>()
  for (const at of times) {
    const date = new Date(at * 1000)
    days.set(day(date), [...(days.get(day(date)) ?? []), clock(date)])
  }
  return [...days]
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}
