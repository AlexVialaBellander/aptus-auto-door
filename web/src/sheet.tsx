import { PlusIcon, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { useEffect, useState, type ReactNode } from "react"

import { DotButton } from "@/dots"
import { words } from "@/lib/api"
import { feel } from "@/lib/feel"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { Switch } from "@/components/ui/switch"

/** The one kind of popup: slides up, and goes away when you tap outside it or swipe it down. */
export function Sheet(props: {
  open: boolean
  onClose: () => void
  title: string
  text: string
  corner?: ReactNode
  children: ReactNode
}) {
  return (
    <Drawer open={props.open} onOpenChange={(open) => !open && props.onClose()}>
      <DrawerContent className="mx-auto max-w-md rounded-t-3xl border-x [@media(max-height:640px)]:max-h-[calc(100dvh-3rem)]">
        <div className="grid gap-6 overflow-y-auto p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] [@media(max-height:640px)]:gap-4 [@media(max-height:640px)]:py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <DrawerTitle className="text-lg/6 font-semibold">{props.title}</DrawerTitle>
              <DrawerDescription className="min-h-6 text-sm/6 text-muted-foreground">{props.text}</DrawerDescription>
            </div>
            {props.corner}
          </div>
          {props.children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

export function Problem({ children }: { children: string }) {
  return children && <p className="text-sm text-destructive">{children}</p>
}

export function ScreenHeader(props: {
  title: string
  line: string
  corner?: { label: string; press: () => void; icon?: LucideIcon; lit?: boolean }
}) {
  const { label, press, icon: Icon = PlusIcon, lit = false } = props.corner ?? {}
  return (
    <header className="flex min-h-12 items-start justify-between">
      <div>
        <h1 className="text-lg/6 font-semibold">{props.title}</h1>
        <p className="h-6 text-sm/6 text-muted-foreground">{props.line}</p>
      </div>
      {props.corner && (
        <button
          type="button"
          aria-label={label}
          onClick={press}
          className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-2xl border"
        >
          <Icon className={cn("size-5 transition-colors", lit && "fill-open text-open")} />
        </button>
      )}
    </header>
  )
}

export function SwitchRow(props: { title: string; line: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between">
      <span>
        <span className="block text-base/6">{props.title}</span>
        <span className="block text-xs/5 text-muted-foreground">{props.line}</span>
      </span>
      <Switch
        checked={props.on}
        onCheckedChange={(on) => {
          props.onChange(on)
          feel("tap")
        }}
      />
    </label>
  )
}

/** A switch that saves right away. It moves under your finger, and moves back if it didn't work. */
export function SavedSwitch(props: { title: string; line: string; on: boolean; save: (on: boolean) => Promise<void> }) {
  const [problem, setProblem] = useState("")
  const [asked, setAsked] = useState<boolean | null>(null)
  const change = async (on: boolean) => {
    setAsked(on)
    setProblem("")
    await props.save(on).catch((error: unknown) => setProblem(words(error)))
    setAsked(null)
  }
  return (
    <>
      <SwitchRow title={props.title} line={props.line} on={asked ?? props.on} onChange={(on) => void change(on)} />
      <Problem>{problem}</Problem>
    </>
  )
}

/** Two pictures next to each other, each with who it is. */
export function Tiles({ children }: { children: ReactNode }) {
  return <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-6">{children}</ul>
}

export function Tile(props: { picture: string | null; name: string; line: string; onPress: () => void }) {
  return (
    <li>
      <button type="button" className="block w-full cursor-pointer text-left" onClick={props.onPress}>
        <span className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-muted text-xs text-muted-foreground">
          {props.picture ? (
            <img src={props.picture} alt="" className="dotted absolute inset-0 size-full object-cover" />
          ) : (
            "No picture"
          )}
        </span>
        <span className="mt-2 block truncate text-base/6 font-semibold">{props.name}</span>
        <span className="block truncate text-xs/5 text-muted-foreground">{props.line}</span>
      </button>
    </li>
  )
}

/** The last thing that was open, so a sheet still shows it while it slides away. */
export function useLast<T>(open: T | null | undefined): T | null {
  const [last, setLast] = useState<T | null>(null)
  if (open && open !== last) setLast(open)
  return open ?? last
}

const SURE = 4 // seconds to tap again

/** A button for something that can't be undone. It asks once more, and gives up if nobody answers. */
export function FinalButton({ act, children }: { act: () => Promise<void>; children: string }) {
  const [asked, setAsked] = useState("") // about what. If it says something else by now, it has to ask again
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const step = busy ? "busy" : asked === children ? "sure" : "idle"
  useEffect(() => {
    if (!asked) return
    const over = setTimeout(() => setAsked(""), SURE * 1000)
    return () => clearTimeout(over)
  }, [asked])
  const press = async () => {
    setProblem("")
    if (step === "idle") return setAsked(children)
    setBusy(true)
    await act().catch((error: unknown) => setProblem(words(error)))
    setAsked("")
    setBusy(false)
  }
  return (
    <>
      <Problem>{problem}</Problem>
      <DotButton danger state={step} lasts={SURE} onClick={() => void press()}>
        {step === "sure" ? "Sure? Tap again" : children}
      </DotButton>
    </>
  )
}
