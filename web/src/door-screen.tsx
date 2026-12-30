import { cn } from "cn"
import { InfoIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { AboutSheet } from "@/about-sheet"
import { CodeEntry } from "@/code-entry"
import { DotButton, Melting, type Pressed } from "@/dots"
import { Street } from "@/entry"
import { door, words, type Me, type Scene } from "@/lib/api"
import { feel } from "@/lib/feel"
import { when } from "@/lib/time"
import type { CallNow } from "@/lib/use-call"
import { useLast } from "@/sheet"
import { Way } from "@/way-screen"
import { seconds, swingAt, TIMING, type Phase, type Swing } from "@/swing"

type Lock = { is: "locked" } | { is: "asking" } | { is: "open"; phase: Phase } | { is: "failed"; why: string }

const LOCKED: Lock = { is: "locked" }

const DOING: Record<Phase, { press: Pressed; text: string }> = {
  green: { press: "done", text: "Unlocked" },
  opening: { press: "filling", text: "Opening" },
  open: { press: "draining", text: "Go in" },
  closing: { press: "idle", text: "Open" }, // tap again and it turns around, like the real one
  shut: { press: "idle", text: "Open" },
}

function saying(lock: Lock): { press: Pressed; text: string } {
  switch (lock.is) {
    case "locked":
      return { press: "idle", text: "Open" }
    case "asking":
      return { press: "busy", text: "Unlocking" }
    case "open":
      return DOING[lock.phase]
    case "failed":
      return { press: "idle", text: lock.why }
    default:
      return lock satisfies never
  }
}

function useScene(): Scene | null {
  const [scene, setScene] = useState<Scene | null>(null)
  useEffect(() => {
    const look = () => void door.scene().then(setScene, () => {})
    look()
    const timer = setInterval(look, 600_000)
    document.addEventListener("visibilitychange", look) // a phone that was away has old weather
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", look)
    }
  }, [])
  return scene
}

const GUIDES = 120 // seconds the way up stays after the door has opened: about what the lift and the walk take

/** All the door camera sees, in front of the entry. The last picture stays while it goes away. */
function Feed({ picture }: { picture: string | null }) {
  const last = useLast(picture)
  return (
    <div
      data-on={picture !== null || undefined}
      className="iris absolute inset-x-6 top-[calc(max(1.5rem,env(safe-area-inset-top))+4rem)] bottom-3 grid grid-rows-1 place-items-center"
    >
      {last && <img src={last} alt="Door camera" className="max-h-full max-w-full rounded-2xl" />}
    </div>
  )
}

export function DoorScreen({ me, call }: { me: Me; call: CallNow }) {
  const [lock, setLock] = useState<Lock>(LOCKED)
  const [swing, setSwing] = useState<Swing | null>(null)
  const [guiding, setGuiding] = useState(false)
  const [asking, setAsking] = useState(false)
  const [painted, setPainted] = useState(false) // until then the entry is there in characters
  const scene = useScene()

  const open = async () => {
    if (saying(lock).press !== "idle") return
    setLock({ is: "asking" })
    try {
      await door.open()
      feel("open")
      const start = seconds()
      setGuiding(false)
      setSwing((last) => ({ start, from: last ? swingAt(last, start).turned : 0 }))
      setLock({ is: "open", phase: "green" })
    } catch (error) {
      feel("failed")
      const failed: Lock = { is: "failed", why: words(error) }
      setLock(failed)
      setTimeout(() => setLock((later) => (later === failed ? LOCKED : later)), 5000)
    }
  }
  // Moves the words along with the door.
  useEffect(() => {
    if (lock.is !== "open" || !swing) return
    const { phase, left } = swingAt(swing, seconds())
    if (phase !== lock.phase) return setLock({ is: "open", phase })
    if (phase === "shut") return
    const next = setTimeout(() => setLock({ is: "open", phase: swingAt(swing, seconds()).phase }), left * 1000 + 20)
    return () => clearTimeout(next)
  }, [lock, swing])

  // Once the door stands open, it shows the way up from there.
  const goIn = lock.is === "open" && lock.phase === "open"
  useEffect(() => {
    if (goIn) setGuiding(true)
  }, [goIn])
  useEffect(() => {
    if (!guiding) return
    const over = setTimeout(() => setGuiding(false), GUIDES * 1000)
    return () => clearTimeout(over)
  }, [guiding])
  const way = guiding && !call.calling ? me.way_up : null

  const { press, text } = saying(lock)
  const [title, line] = call.calling
    ? [
        call.names.length ? new Intl.ListFormat("en-GB").format(call.names) : "Someone",
        call.letIn ? "Let in" : call.photo ? "Live from the door" : "At the door, no picture yet",
      ]
    : way
      ? ["Way up", way.floor]
      : [me.address, me.home ? (scene?.weather ?? "") : me.ends ? `Your key ends ${when(me.ends)}` : ""]
  return (
    <main className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className={cn("size-full transition-opacity duration-1000", call.calling && "opacity-30")}>
          {!painted && <CodeEntry />}
          {scene && <Street scene={scene} swing={swing} onShown={() => setPainted(true)} />}
        </div>
        <Feed picture={call.calling ? call.photo : null} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-linear-to-b from-background/85 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-background to-transparent" />
        {me.way_up && (
          <div
            data-on={way !== null || undefined}
            className="iris absolute inset-0 flex flex-col bg-background px-6 pt-[calc(max(1.5rem,env(safe-area-inset-top))+3rem)] pb-2"
          >
            <Way way={me.way_up} on={way !== null} />
          </div>
        )}
        <header className="pointer-events-none absolute inset-x-6 top-[max(1.5rem,env(safe-area-inset-top))]">
          <h1 className="text-lg/6 font-semibold">
            <Melting left>{title}</Melting>
          </h1>
          <p className="flex h-6 items-center gap-2 text-sm/6 text-foreground/75">
            {call.calling && call.photo && <i className="size-2 animate-pulse rounded-full bg-destructive" />}
            <Melting left>{line}</Melting>
          </p>
        </header>
        {me.home && (
          <button
            type="button"
            aria-label="About this door"
            onClick={() => setAsking(true)}
            className={cn(
              "absolute top-[calc(max(1.5rem,env(safe-area-inset-top))-0.75rem)] right-3 grid size-12 cursor-pointer place-items-center text-foreground/75 transition-opacity duration-500 hover:text-foreground",
              (call.calling || way) && "pointer-events-none opacity-0"
            )}
          >
            <InfoIcon className="size-5" />
          </button>
        )}
      </div>
      <div className="px-6 pt-3">
        <DotButton
          state={press}
          lasts={press === "filling" ? TIMING.opening * (1 - (swing?.from ?? 0)) : TIMING.open}
          label="Open the door"
          onClick={() => void open()}
          bad={lock.is === "failed"}
        >
          {text}
        </DotButton>
      </div>
      {me.home && <AboutSheet open={asking} onClose={() => setAsking(false)} />}
    </main>
  )
}
