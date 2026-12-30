import { useCallback, useEffect, useState } from "react"

import { isTold, tellMe, type Told } from "@/lib/phone"
import { SavedSwitch, Sheet } from "@/sheet"

/** If this phone is told, and the way to change it. */
export function useTold() {
  const [told, setTold] = useState<Told>("off")
  const look = useCallback(() => isTold().then(setTold, () => {}), [])
  useEffect(() => void look(), [look])
  return { told, look }
}

export function PhoneSheet(props: {
  open: boolean
  onClose: () => void
  told: Told
  look: () => Promise<void>
  pushKey: string
}) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title="Notifications" text="Every ring and every opening">
      <Inside {...props} />
    </Sheet>
  )
}

function Inside({ told, look, pushKey }: { told: Told; look: () => Promise<void>; pushKey: string }) {
  switch (told) {
    case "on":
    case "off":
      return (
        <SavedSwitch
          title="On this device"
          line="Also when the page is closed"
          on={told === "on"}
          save={async (on) => {
            await tellMe(on, pushKey).finally(look)
          }}
        />
      )
    case "home screen":
      return (
        <ol className="grid gap-4 text-base/6">
          <li>1. Share, Add to Home Screen</li>
          <li>2. Open Door there, tap the bell</li>
        </ol>
      )
    case "blocked":
      return <p className="text-base/6">Turned off for this page. Allow them in your settings</p>
    case "never":
      return <p className="text-base/6">This browser can't show them</p>
    default:
      return told satisfies never
  }
}
