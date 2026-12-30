import { cn } from "cn"
import { useEffect, useState } from "react"

import { CallsScreen } from "@/calls-screen"
import { DoorScreen } from "@/door-screen"
import { FacesScreen } from "@/faces-screen"
import { KeysScreen } from "@/keys-screen"
import { door, whenRefused, type Me, type Refusal } from "@/lib/api"
import { useNow } from "@/lib/time"
import { useCall, type CallNow } from "@/lib/use-call"
import { Arriving, Refused } from "@/refused"
import { SetupScreen } from "@/setup-screen"
import { HAS_SIRI, SiriScreen } from "@/siri-screen"
import { WayScreen } from "@/way-screen"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type Visitor = { is: "unknown" } | { is: "here"; me: Me } | { is: "refused"; why: Refusal | { key: "offline" } }

export function App() {
  const [visitor, setVisitor] = useState<Visitor>({ is: "unknown" })
  const look = () =>
    void door.me().then(
      (me) => setVisitor({ is: "here", me }),
      () => {}
    )

  useEffect(() => {
    let refused = false
    let again: ReturnType<typeof setTimeout>
    whenRefused((why) => {
      refused = true
      setVisitor({ is: "refused", why })
    })
    const arrive = () =>
      door.me().then(
        (me) => setVisitor({ is: "here", me }),
        () => {
          if (refused) return
          setVisitor({ is: "refused", why: { key: "offline" } })
          again = setTimeout(() => void arrive(), 3000)
        }
      )
    void arrive()
    return () => clearTimeout(again)
  }, [])

  switch (visitor.is) {
    case "unknown":
      return (
        <Card>
          <Arriving />
        </Card>
      )
    case "refused":
      return <Card>{visitor.why.key === "setup" ? <SetupScreen /> : <Refused why={visitor.why} />}</Card>
    case "here":
      return <Card>{visitor.me.home ? <Home me={visitor.me} onMine={look} /> : <Guest me={visitor.me} />}</Card>
    default:
      return visitor satisfies never
  }
}

/** The whole screen on a phone, a card in the middle on anything bigger. */
function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto h-full max-w-md overflow-hidden sm:py-6">
      <div className="h-full overflow-hidden sm:max-h-[900px] sm:rounded-3xl sm:border">{children}</div>
    </div>
  )
}

const QUIET: CallNow = { calling: false }

function Guest({ me }: { me: Me }) {
  const now = useNow()
  if (me.ends && now >= me.ends) return <Refused why={{ key: "ended", name: me.name, ended: me.ends }} />
  return <Screens me={me} call={QUIET} onMine={() => {}} />
}

function Home({ me, onMine }: { me: Me; onMine: () => void }) {
  return <Screens me={me} call={useCall()} onMine={onMine} />
}

/** What the key may see, one tab each. A key that only opens has no tabs. */
function Screens({ me, call, onMine }: { me: Me; call: CallNow; onMine: () => void }) {
  const [tab, setTab] = useState("door")
  // A tap on a notification lands on the door, where the camera is.
  useEffect(() => {
    const show = () => setTab("door")
    navigator.serviceWorker?.addEventListener("message", show)
    return () => navigator.serviceWorker?.removeEventListener("message", show)
  }, [])
  const tabs = [
    { value: "door", label: "Door", show: true },
    { value: "way", label: "Way up", show: me.way_up !== null },
    { value: "siri", label: "Siri", show: me.siri && HAS_SIRI },
    { value: "keys", label: "Keys", show: me.home },
    { value: "calls", label: "Calls", show: me.home },
    { value: "faces", label: "Faces", show: me.home },
  ].filter(({ show }) => show)
  return (
    <Tabs value={tab} onValueChange={setTab} className="h-full gap-0">
      <TabsContent keepMounted value="door" className="min-h-0">
        <DoorScreen me={me} call={call} />
      </TabsContent>
      {me.way_up && (
        <TabsContent keepMounted value="way" className="min-h-0">
          <WayScreen way={me.way_up} on={tab === "way"} />
        </TabsContent>
      )}
      <TabsContent keepMounted value="siri" className="min-h-0">
        <SiriScreen on={tab === "siri"} />
      </TabsContent>
      {me.home && (
        <>
          <TabsContent keepMounted value="keys" className="min-h-0 overflow-y-auto">
            <KeysScreen me={me} visible={tab === "keys"} onMine={onMine} />
          </TabsContent>
          <TabsContent keepMounted value="calls" className="min-h-0 overflow-y-auto">
            <CallsScreen visible={tab === "calls" && !call.calling} pushKey={me.push_key} />
          </TabsContent>
          <TabsContent keepMounted value="faces" className="min-h-0 overflow-y-auto">
            <FacesScreen />
          </TabsContent>
        </>
      )}
      {tabs.length > 1 ? (
        <TabsList className="mx-6 mt-2 mb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {tabs.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              <span className="relative">
                {label}
                <span
                  className={cn(
                    "absolute top-1/2 -right-3.5 size-1.5 -translate-y-1/2 rounded-full bg-open transition duration-500",
                    !(value === "door" && call.calling && tab !== "door") && "scale-0 opacity-0"
                  )}
                />
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      ) : (
        <div className="h-[max(1.5rem,env(safe-area-inset-bottom))] shrink-0" />
      )}
    </Tabs>
  )
}
