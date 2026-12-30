import { cn } from "cn"
import { useEffect, useState } from "react"

import { BLUE, clock, DotButton, Dots, GREEN, mixColor, WHITE, type Paint, type Pressed } from "@/dots"
import { door, words } from "@/lib/api"
import { feel } from "@/lib/feel"
import { smooth } from "@/light"
import { ScreenHeader } from "@/sheet"

export const HAS_SIRI = /iPhone|iPad|Macintosh/.test(navigator.userAgent)

// What is said, with the second each part starts. The file is named the same, that is how Siri knows it.
const ASK = [
  { says: "Hey Siri,", at: 0.5 },
  { says: "unlock", at: 1.5 },
  { says: "the door", at: 1.95 },
]
const FILE = "Unlock the door.shortcut"
const ASKING = [0.55, 0.8, 1.02, 1.5, 1.75, 1.95, 2.2] // every syllable
const ANSWERED = 3.5
const ANSWERING = [3.5, 3.7, 3.95, 4.15]
const LASTS = 7

const loud = (syllables: number[], now: number) =>
  Math.max(...syllables.map((at) => smooth(at - 0.06, at + 0.04, now) * Math.exp(-Math.max(0, now - at) * 3.6)))

/** A voice: loud in the middle, quiet at the sides. Blue asks, green answers. */
const paintVoice: Paint = (x, y, cols, rows) => {
  const now = clock() % LASTS
  const [ask, answer] = [loud(ASKING, now), loud(ANSWERING, now)]
  const aside = (x - (cols - 1) / 2) / cols
  const ripple = 0.55 + 0.45 * Math.sin(x * 0.55 - now * 9) * Math.sin(x * 0.23 + now * 5)
  const high = 0.03 + Math.max(ask, answer * 0.7) * Math.exp(-((aside / 0.27) ** 2)) * ripple
  const away = Math.abs(y - (rows - 1) / 2) / rows
  const light = smooth(high * 0.62, high * 0.1, away)
  return [light, mixColor(answer > ask ? GREEN : BLUE, WHITE, light ** 2)]
}

type Step = { is: "ready" } | { is: "making" } | { is: "made" } | { is: "failed"; why: string }

const BUTTON: Record<Exclude<Step["is"], "failed">, { press: Pressed; text: string }> = {
  ready: { press: "idle", text: "Add to Siri" },
  making: { press: "busy", text: "Making it" },
  made: { press: "idle", text: "Add to Siri" },
}

/** One press gives you a shortcut with your own key in it. It stops working when the key does. */
export function SiriScreen({ on }: { on: boolean }) {
  const [step, setStep] = useState<Step>({ is: "ready" })
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => setNow(clock() % LASTS), 100)
    return () => clearInterval(timer)
  }, [on])

  const add = async () => {
    setStep({ is: "making" })
    try {
      save(await door.siri())
      feel("made")
      setStep({ is: "made" })
    } catch (error) {
      feel("failed")
      setStep({ is: "failed", why: words(error) })
    }
  }
  const { press, text } = step.is === "failed" ? { press: "idle" as const, text: step.why } : BUTTON[step.is]
  return (
    <main className="flex h-full flex-col p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-0">
      <ScreenHeader
        title="Siri"
        line={step.is === "made" ? "Open it, then Add Shortcut" : "Opens the door when you say"}
      />
      <Dots paint={paintVoice} live={() => on} className="-mx-6 min-h-0 w-auto flex-1" />
      <p className="py-8 text-center text-2xl/8 font-semibold">
        {ASK.map(({ says, at }) => (
          <span
            key={says}
            className={cn("transition-colors duration-300", now < at && "text-foreground/35", at === 0.5 && "block")}
          >
            {says}{" "}
          </span>
        ))}
        <span
          className={cn(
            "mt-2 block text-sm/6 font-normal transition-opacity duration-300",
            now < ANSWERED && "opacity-0"
          )}
        >
          The door is open.
        </span>
      </p>
      <DotButton state={press} bad={step.is === "failed"} onClick={() => void add()}>
        {text}
      </DotButton>
    </main>
  )
}

function save(shortcut: Blob) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(shortcut)
  link.download = FILE
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
