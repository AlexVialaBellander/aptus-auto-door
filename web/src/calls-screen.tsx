import { BellIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { door, type PastCall } from "@/lib/api"
import { when } from "@/lib/time"
import { PhoneSheet, useTold } from "@/phone-sheet"
import { FinalButton, ScreenHeader, Sheet, Tile, Tiles, useLast } from "@/sheet"

type Shown = PastCall & { picture: string | null }

const who = ({ names }: PastCall) => (names.length ? new Intl.ListFormat("en-GB").format(names) : "Someone")
const long = ({ since, until }: PastCall) =>
  `${Math.floor((until - since) / 60)}:${String((until - since) % 60).padStart(2, "0")}`

/** Everyone who rang, the newest first. */
export function CallsScreen({ visible, pushKey }: { visible: boolean; pushKey: string }) {
  const phone = useTold()
  const [bell, setBell] = useState(false)
  const [calls, setCalls] = useState<Shown[] | null>(null)
  const [opened, setOpened] = useState<number | null>(null)

  const refresh = useCallback(async () => {
    const show = async (call: PastCall) => ({ ...call, picture: await door.callPicture(call).catch(() => null) })
    const next = await Promise.all((await door.calls()).map(show))
    setCalls((last) => {
      for (const { picture } of last ?? []) if (picture) URL.revokeObjectURL(picture)
      return next
    })
  }, [])
  useEffect(() => {
    if (visible) void refresh().catch(() => {})
  }, [visible, refresh])

  return (
    <main className="p-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <ScreenHeader
        title="Calls"
        line={calls ? (calls.length ? "Kept for 30 days" : "Nobody has rung yet") : ""}
        corner={{ label: "Notifications", icon: BellIcon, lit: phone.told === "on", press: () => setBell(true) }}
      />
      <PhoneSheet open={bell} onClose={() => setBell(false)} {...phone} pushKey={pushKey} />
      <Tiles>
        {calls?.map((call) => (
          <Tile
            key={call.since}
            picture={call.picture}
            name={who(call)}
            line={when(call.since)}
            onPress={() => setOpened(call.since)}
          />
        ))}
      </Tiles>
      <CallSheet
        call={calls?.find(({ since }) => since === opened)}
        onClose={() => setOpened(null)}
        onForgotten={refresh}
      />
    </main>
  )
}

function CallSheet(props: { call: Shown | undefined; onClose: () => void; onForgotten: () => Promise<void> }) {
  const call = useLast(props.call)
  if (!call) return null
  return (
    <Sheet
      open={props.call !== undefined}
      onClose={props.onClose}
      title={who(call)}
      text={`${when(call.since)} · ${long(call)}${call.let_in ? " · Let in" : ""}`}
    >
      {call.filmed && <Film key={call.since} call={call} />}
      <FinalButton
        act={async () => {
          await door.forgetCall(call)
          await props.onForgotten()
          props.onClose()
        }}
      >
        Delete
      </FinalButton>
    </Sheet>
  )
}

/** The picture stands still until the film is here. */
function Film({ call }: { call: Shown }) {
  const [film, setFilm] = useState<string>()
  useEffect(() => {
    let mine: string | undefined
    let gone = false
    const load = async () => {
      mine = await door.callFilm(call)
      if (gone) URL.revokeObjectURL(mine)
      else setFilm(mine)
    }
    load().catch(() => {})
    return () => {
      gone = true
      if (mine) URL.revokeObjectURL(mine)
    }
  }, [call])
  return (
    <video
      src={film}
      poster={call.picture ?? undefined}
      autoPlay
      muted
      loop
      playsInline
      controls
      className="max-h-[50dvh] w-full rounded-2xl bg-muted object-contain"
    />
  )
}
