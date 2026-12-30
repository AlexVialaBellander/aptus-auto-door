import { useEffect, useState } from "react"

import { door, type Call } from "@/lib/api"
import { feel } from "@/lib/feel"

export type CallNow = { calling: false } | { calling: true; names: string[]; photo: string | null; letIn: boolean }

const NO_CALL: Call & CallNow = { calling: false }

/** Asks if someone is calling, every 2 s, and three times a second for a new picture while they are. */
export function useCall(): CallNow {
  const [now, setNow] = useState<CallNow>(NO_CALL)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    let photo: string | null = null

    const showPhoto = async () => {
      const next = await door.camera().catch(() => null)
      if (!next) return
      const image = new Image()
      image.src = next
      await image.decode().catch(() => {}) // ready before it is shown, so it never flickers
      if (photo) URL.revokeObjectURL(photo)
      photo = next
    }

    const look = async (wasCalling: boolean, wasLetIn: boolean) => {
      const call = document.hidden ? NO_CALL : await door.call().catch(() => NO_CALL)
      if (call.calling && call.picture) await showPhoto()
      if (stopped) return
      if (call.calling && !wasCalling) feel("ring")
      const letIn = call.calling && call.let_in
      if (letIn && !wasLetIn) feel("open")
      if (!call.calling) photo = null
      setNow(call.calling ? { calling: true, names: call.names, photo, letIn } : NO_CALL)
      timer = setTimeout(() => void look(call.calling, letIn), call.calling ? 330 : 2000)
    }
    void look(false, false)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [])

  return now
}
