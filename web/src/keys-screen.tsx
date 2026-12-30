import { CalendarIcon } from "lucide-react"
import { useCallback, useEffect, useState, type FormEvent } from "react"

import { DotButton } from "@/dots"
import { KeySignal, KeyPicker } from "@/key-signal"
import { door, words, type Key, type Me } from "@/lib/api"
import { byDay, closeOf, endAt, lastDay, place, timeLeft, useNow, when } from "@/lib/time"
import { feel } from "@/lib/feel"
import { FinalButton, Problem, SavedSwitch, ScreenHeader, Sheet, SwitchRow, useLast } from "@/sheet"
import { Input } from "@/components/ui/input"

export function KeysScreen(props: { me: Me; visible: boolean; onMine: () => void }) {
  const { me, visible, onMine } = props
  const [keys, setKeys] = useState<Key[]>([])
  const [lending, setLending] = useState(false)
  const [opened, setOpened] = useState<number | null>(null)
  const now = useNow()
  const refresh = useCallback(() => door.keys().then(setKeys, () => {}), [])
  useEffect(() => {
    if (visible) void refresh()
  }, [visible, refresh])

  const live = keys.filter((key) => !key.ends || key.ends > now)
  const home = live.filter((key) => key.home).length
  return (
    <main className="p-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <ScreenHeader
        title="Keys"
        line={live.length ? `${home} ${home === 1 ? "lives" : "live"} here · ${live.length - home} lent` : ""}
        corner={{ label: "Lend a key", press: () => setLending(true) }}
      />
      <ul className="mt-8 grid gap-7">
        {live.map((key) => (
          <li key={key.id}>
            <KeyRow held={key} mine={key.id === me.id} now={now} onPress={() => setOpened(key.id)} />
          </li>
        ))}
      </ul>
      <LendSheet open={lending} onClose={() => setLending(false)} onMade={refresh} me={me} />
      <KeySheet
        held={live.find((key) => key.id === opened)}
        mine={opened === me.id}
        me={me}
        onClose={() => setOpened(null)}
        onChanged={async () => {
          await refresh()
          if (opened === me.id) onMine()
        }}
      />
    </main>
  )
}

function KeyRow(props: { held: Key; mine: boolean; now: number; onPress: () => void }) {
  const { held, mine, now } = props
  return (
    <button type="button" onClick={props.onPress} className="block w-full cursor-pointer text-left">
      <span className="flex justify-between gap-4 text-base/6">
        <span className="truncate font-semibold">{held.name}</span>
        <span className="shrink-0">{held.ends ? timeLeft(held.ends, now) : held.home ? "Lives here" : "Forever"}</span>
      </span>
      <KeySignal name={held.name} at={place(held.ends && held.ends - now)} className="mt-1.5 mb-1" />
      <span className="block text-xs/5 text-muted-foreground">
        {mine && "You · "}
        {held.uses[0] ? `Opened ${when(held.uses[0])}` : mine ? "Not used yet" : "Not used yet · Tap to send"}
      </span>
    </button>
  )
}

/** Every time a key opened the door, what it shows, its link, and the way to end it. */
function KeySheet(props: {
  held: Key | undefined
  mine: boolean
  me: Me
  onClose: () => void
  onChanged: () => Promise<void>
}) {
  const held = useLast(props.held)
  if (!held) return null
  return (
    <Sheet
      open={props.held !== undefined}
      onClose={props.onClose}
      title={`${held.name}'s key`}
      text={held.home && !held.ends ? "Lives here" : lasts(held.ends)}
    >
      <dl className="grid max-h-[30dvh] gap-3 overflow-y-auto text-sm/6">
        {byDay(held.uses).map(([day, times]) => (
          <div key={day} className="flex justify-between gap-8">
            <dt className="shrink-0">{day}</dt>
            <dd className="flex flex-wrap justify-end gap-x-4 text-muted-foreground">
              {times.map((time, index) => (
                <span key={index}>{time}</span>
              ))}
            </dd>
          </div>
        ))}
        {held.uses.length === 0 && <p className="text-muted-foreground">Not used yet</p>}
      </dl>
      {props.me.has_way && (
        <SavedSwitch
          {...WAY}
          on={held.way}
          save={async (way) => {
            await door.showWay(held.id, way)
            await props.onChanged()
          }}
        />
      )}
      {!props.mine && (
        <div className="grid gap-3">
          <SendButton held={held} link={props.me.link} />
          <FinalButton
            act={async () => {
              await door.takeBack(held.id)
              await props.onChanged()
              props.onClose()
            }}
          >
            Take it back
          </FinalButton>
        </div>
      )}
    </Sheet>
  )
}

const WAY = { title: "Shows the way up", line: "From the street to your door" }

const lasts = (ends: number | null) => (ends ? `Until ${when(ends)}` : "Until you take it back")

function LendSheet(props: { open: boolean; onClose: () => void; onMade: () => Promise<void>; me: Me }) {
  const [made, setMade] = useState<Key | null>(null)
  const [name, setName] = useState("")
  const [end, setEnd] = useState<{ at: number } | { day: string }>({ at: 0.4 }) // dragged to, or picked
  const now = useNow()
  const ends = "day" in end ? closeOf(end.day) : endAt(end.at, now)
  const at = "day" in end ? place(closeOf(end.day) - now) : end.at
  const close = () => {
    props.onClose()
    setTimeout(() => {
      setMade(null)
      setName("")
    }, 400) // after it has slid away
  }

  if (made)
    return (
      <Sheet open={props.open} onClose={close} title={`${made.name}'s key`} text={lasts(made.ends)}>
        <KeySignal name={made.name} at={at} forming />
        <SendButton held={made} link={props.me.link} />
      </Sheet>
    )
  return (
    <Sheet
      open={props.open}
      onClose={close}
      title="Lend a key"
      text={lasts(ends)}
      corner={<DayPicker ends={ends} today={lastDay(now)} onPick={(day) => setEnd({ day })} />}
    >
      <KeyPicker name={name} at={at} says={lasts(ends)} onMove={(to) => setEnd({ at: to })} />
      <LendForm
        name={name}
        onName={setName}
        ends={ends}
        hasWay={props.me.has_way}
        onMade={async (key) => {
          await props.onMade()
          setMade(key)
        }}
      />
    </Sheet>
  )
}

/** The phone's or the browser's own calendar. */
function DayPicker(props: { ends: number | null; today: string; onPick: (day: string) => void }) {
  return (
    <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl border has-focus-visible:border-foreground/60">
      <CalendarIcon className="size-5" />
      <input
        type="date"
        aria-label="Pick the last day"
        min={props.today}
        value={props.ends ? lastDay(props.ends) : ""}
        onClick={(event) => {
          feel("tap")
          event.currentTarget.showPicker()
        }}
        onChange={({ target }) => {
          if (target.value >= props.today) props.onPick(target.value)
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </span>
  )
}

function LendForm(props: {
  name: string
  onName: (name: string) => void
  ends: number | null
  hasWay: boolean
  onMade: (key: Key) => Promise<void>
}) {
  const [home, setHome] = useState(false)
  const [way, setWay] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  const make = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem("")
    try {
      await props.onMade(await door.lend({ name: props.name.trim(), ends: props.ends, home, way }))
      feel("made")
    } catch (error) {
      setProblem(words(error))
      setBusy(false)
    }
  }

  return (
    <form className="grid gap-6 [@media(max-height:640px)]:gap-4" onSubmit={(event) => void make(event)}>
      <Input
        aria-label="Who is it for?"
        placeholder="Who is it for?"
        value={props.name}
        onChange={(event) => props.onName(event.target.value)}
        maxLength={40}
        autoComplete="off"
        required
      />
      <SwitchRow title="Lives here" line="Sees callers, lends keys" on={home} onChange={setHome} />
      {props.hasWay && <SwitchRow {...WAY} on={way} onChange={setWay} />}
      <Problem>{problem}</Problem>
      <DotButton state={busy ? "busy" : "idle"}>Make the key</DotButton>
    </form>
  )
}

/** A key is a link. On a phone this opens the usual share menu, on a computer it copies the link. */
function SendButton({ held, link: reached }: { held: Key; link: string | null }) {
  const [copied, setCopied] = useState(false)
  const [problem, setProblem] = useState("")
  const link = `${reached ?? location.origin}/#${held.secret}`
  const shares = typeof navigator.share === "function"
  useEffect(() => {
    if (!copied) return
    const over = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(over)
  }, [copied])
  const send = async () => {
    setProblem("")
    try {
      if (shares) return await navigator.share({ title: "A key to the door", url: link })
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return // they closed the menu
    }
    await navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => setProblem("Your browser won't let me copy the link.")
    )
  }
  return (
    <div className="grid gap-3">
      {!reached && (
        <p className="text-sm text-pretty text-muted-foreground">
          Only opens on your own devices, until the door has a public address.
        </p>
      )}
      <Problem>{problem}</Problem>
      <DotButton onClick={() => void send()}>
        {copied ? "Copied" : shares ? "Send the link" : "Copy the link"}
      </DotButton>
    </div>
  )
}
