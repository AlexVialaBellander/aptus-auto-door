import { cn } from "cn"
import { useState, type FormEvent, type ReactNode } from "react"
import { encode } from "uqr"

import { CodeEntry } from "@/code-entry"
import { DotButton } from "@/dots"
import { door, words, type Login, type Mine, type Portal } from "@/lib/api"
import { feel } from "@/lib/feel"
import { Input } from "@/components/ui/input"

type Step =
  { at: "login" } | { at: "door"; doors: Portal[] } | { at: "home"; door: number } | { at: "key"; link: string } // only on a computer: the phone still has to get it

const ON_PHONE = window.matchMedia("(pointer: coarse)").matches

/** The first visit, when nobody lives here yet. The street above, one question at a time below. */
export function SetupScreen() {
  return (
    <main className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <CodeEntry />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-background to-transparent" />
      </div>
      <Questions />
    </main>
  )
}

function Questions() {
  const [step, setStep] = useState<Step>({ at: "login" })
  const [login, setLogin] = useState<Login>({ url: "", username: "", password: "" })
  const [mine, setMine] = useState<Mine>({ address: "", town: "", name: "" })

  switch (step.at) {
    case "login":
      return (
        <Question
          title="Your Aptus login"
          line="The one you open the door with today"
          button="Log in"
          act={async () => {
            const doors = await door.tryLogin(login)
            const [only, ...more] = doors
            setStep(only && !more.length ? { at: "home", door: only.door } : { at: "door", doors })
          }}
        >
          <Field
            says="Web address of the login page"
            value={login.url}
            onType={(url) => setLogin({ ...login, url })}
            inputMode="url"
            autoCapitalize="none"
            className="normal-case placeholder:uppercase"
            autoComplete="url"
          />
          <Field
            says="Username"
            value={login.username}
            onType={(username) => setLogin({ ...login, username })}
            autoCapitalize="none"
            className="normal-case placeholder:uppercase"
            autoComplete="username"
          />
          <Field
            says="Password"
            value={login.password}
            onType={(password) => setLogin({ ...login, password })}
            type="password"
            autoComplete="current-password"
          />
        </Question>
      )
    case "door":
      return <WhichDoor doors={step.doors} onPick={(picked) => setStep({ at: "home", door: picked })} />
    case "home":
      return (
        <Question
          title="Where do you live?"
          line="Only people with a key see this"
          button="Make my key"
          act={async () => {
            const secret = await door.moveIn({ ...login, ...mine, door: step.door })
            history.replaceState(null, "", `#${secret}`) // from now on this page is theirs, also after a reload
            feel("made")
            if (ON_PHONE) location.reload()
            else setStep({ at: "key", link: location.href })
          }}
        >
          <Field
            says="Street and number"
            value={mine.address}
            onType={(address) => setMine({ ...mine, address })}
            autoComplete="street-address"
            maxLength={60}
          />
          <Field
            says="Town, for the weather"
            value={mine.town}
            onType={(town) => setMine({ ...mine, town })}
            autoComplete="address-level2"
          />
          <Field
            says="Your first name"
            value={mine.name}
            onType={(name) => setMine({ ...mine, name })}
            autoComplete="given-name"
            maxLength={40}
          />
        </Question>
      )
    case "key":
      return (
        <Question
          title="This is your key"
          line="Point your phone's camera at it"
          button="Open it here"
          act={async () => location.reload()}
        >
          <Code link={step.link} />
        </Question>
      )
    default:
      return step satisfies never
  }
}

function WhichDoor({ doors, onPick }: { doors: Portal[]; onPick: (door: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <Question
      title="Which door is yours?"
      line="This doesn't open it"
      button="This one"
      act={async () => {
        if (picked === null) throw new Error("Tap yours first.")
        onPick(picked)
      }}
    >
      {doors.map((one) => (
        <button
          key={one.door}
          type="button"
          aria-pressed={one.door === picked}
          onClick={() => setPicked(one.door)}
          className={cn(
            "h-14 shrink-0 cursor-pointer truncate rounded-2xl border px-4 text-left text-base transition-colors",
            one.door === picked && "border-open text-open"
          )}
        >
          {one.name}
        </button>
      ))}
    </Question>
  )
}

/** Every one is as high as the others, so nothing moves in between. */
function Question(props: {
  title: string
  line: string
  button: string
  act: () => Promise<void>
  children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const answer = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem("")
    await props.act().catch((error: unknown) => {
      setProblem(words(error))
      feel("failed")
    })
    setBusy(false)
  }
  return (
    <form
      key={props.title}
      onSubmit={(event) => void answer(event)}
      className="grid shrink-0 gap-6 p-6 pt-0 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <header className="animate-in duration-500 fade-in">
        <h1 className="text-lg/6 font-semibold">{props.title}</h1>
        <p role="status" className={cn("text-sm/6", problem ? "text-destructive" : "text-muted-foreground")}>
          {problem || props.line}
        </p>
      </header>
      <div className="flex h-48 animate-in flex-col gap-3 overflow-y-auto duration-500 fade-in">{props.children}</div>
      <DotButton state={busy ? "busy" : "idle"}>{props.button}</DotButton>
    </form>
  )
}

type FieldProps = Omit<React.ComponentProps<typeof Input>, "value"> & {
  says: string
  value: string
  onType: (value: string) => void
}

function Field({ says, onType, ...props }: FieldProps) {
  return (
    <Input
      aria-label={says}
      placeholder={says}
      onChange={(event) => onType(event.target.value)}
      autoCorrect="off"
      spellCheck={false}
      required
      {...props}
    />
  )
}

/** The link as a picture that phones can read. Black on white, because some of them can't read the other way round. */
function Code({ link }: { link: string }) {
  const { data, size } = encode(link, { ecc: "M", border: 3 })
  const dots = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : [])))
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Your key"
      className="h-48 self-center rounded-2xl bg-white"
    >
      <path d={dots.join("")} shapeRendering="crispEdges" />
    </svg>
  )
}
