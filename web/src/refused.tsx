import { CodeEntry } from "@/code-entry"
import { DeadKey } from "@/key-signal"
import type { Refusal } from "@/lib/api"
import { when } from "@/lib/time"

type Why = Exclude<Refusal, { key: "setup" }> | { key: "offline" }

/** Anyone without a working key ends up here. It never says where the door is. */
export function Refused({ why }: { why: Why }) {
  const { title, line, next } = saying(why)
  return (
    <main className="relative flex h-full flex-col justify-between p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {why.key !== "ended" && (
        <>
          <CodeEntry searching={why.key === "offline"} locked={why.key !== "offline"} />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-linear-to-b from-background via-background/70 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-background via-background/80 to-transparent" />
        </>
      )}
      <header className="relative">
        <h1 className="text-lg/6 font-semibold">{title}</h1>
        <p className="min-h-6 text-sm/6 text-foreground/75">{line}</p>
      </header>
      {why.key === "ended" && <DeadKey name={why.name} />}
      <p className="relative text-base/6 text-pretty">{next}</p>
    </main>
  )
}

/** Only seen when the first answer is slow. */
export function Arriving() {
  return (
    <main className="relative h-full animate-in delay-1000 duration-500 fill-mode-both fade-in">
      <CodeEntry searching />
    </main>
  )
}

function saying(why: Why): { title: string; line: string; next: string } {
  switch (why.key) {
    case "none":
      return { title: "No key", line: "This door only opens with one", next: "Got a link? Open all of it" }
    case "unknown":
      return { title: "Wrong key", line: "This link opens nothing", next: "Check you got all of it" }
    case "ended":
      return { title: `${why.name}'s key`, line: `Ended ${when(why.ended)}`, next: "Ask for a new one" }
    case "offline":
      return { title: "No answer", line: "The door can't be reached", next: "Trying again" }
    default:
      return why satisfies never
  }
}
