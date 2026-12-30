import { createUISFX } from "uisfx"

/** What you hear and feel, all in one place: a sound from uisfx's minimal set, how loud, and how many ticks. */
const MOMENTS = {
  tap: { sound: "press", loud: 0.35, ticks: 1 },
  tab: { sound: "select", loud: 0.35, ticks: 1 },
  step: { sound: "snap", loud: 0.3, ticks: 1 },
  made: { sound: "success", loud: 0.6, ticks: 2 },
  ring: { sound: "notification", loud: 0.7, ticks: 2 },
  open: { sound: "unlock", loud: 0.7, ticks: 2 },
  failed: { sound: "error", loud: 0.6, ticks: 3 },
} as const

const ui = createUISFX({ pack: "minimal", volume: 1 })
let tapped = false

export function feel(moment: keyof typeof MOMENTS, felt = true) {
  // Before the first tap the browser would hold it all back, and play the sound at that tap instead.
  if (!tapped) return
  const { sound, loud, ticks } = MOMENTS[moment]
  ui.play(sound, { volume: loud })
  if (felt) tick(ticks)
}

// iPhones have no web call for a tick. But their own switch ticks when it is flipped, so we flip a hidden one. From
// iOS 26.5 only a finger can do that, which is why DotButton has a real one on top.
const SWITCH = document.createElement("label")
SWITCH.style.display = "none"
SWITCH.append(Object.assign(document.createElement("input"), { type: "checkbox" }))
SWITCH.firstElementChild?.setAttribute("switch", "")
document.head.append(SWITCH)
export const HAS_SWITCH = "switch" in HTMLInputElement.prototype

function tick(times: number) {
  for (let one = 0; one < times; one++)
    setTimeout(() => (HAS_SWITCH ? SWITCH.click() : navigator.vibrate?.(12)), one * 110)
}

/** Every button answers a touch. One with its own answer says so with data-answers. */
export function answerTouches() {
  // A phone only lets sound start inside a tap, and stops it again after a call or a locked screen.
  const wake = ({ isTrusted }: Event) => {
    if (!isTrusted) return
    tapped = true
    void ui.unlock()
  }
  for (const touch of ["pointerdown", "keydown", "click"]) addEventListener(touch, wake, true)
  addEventListener(
    "click",
    ({ target, isTrusted }) => {
      const on = target instanceof Element ? target.closest("button, [role=tab]") : null
      // A press that came through the switch on top of a DotButton has already ticked.
      if (on && !on.hasAttribute("data-answers")) feel(on.role === "tab" ? "tab" : "tap", isTrusted)
    },
    true
  )
}
