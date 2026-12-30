import { door } from "@/lib/api"

/** If this phone gets notifications. An iPhone only can from the Home Screen, and nothing helps on a `never`. */
export type Told = "on" | "off" | "blocked" | "home screen" | "never"

// An iPad says it is a Mac, but a Mac has no touch screen.
const IPHONE =
  /iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))

const subscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()

export async function isTold(): Promise<Told> {
  if (!("serviceWorker" in navigator && "PushManager" in window)) return IPHONE ? "home screen" : "never"
  if (Notification.permission === "denied") return "blocked"
  const phone = await subscription()
  if (!phone) return "off"
  await door.tellPhone(phone) // it may have come back with another key
  return "on"
}

export async function tellMe(on: boolean, pushKey: string) {
  if (on) {
    // The question has to come right after the tap, before anything that takes time.
    if ((await Notification.requestPermission()) !== "granted") throw new Error("This phone said no.")
    await navigator.serviceWorker.register("/worker.js")
    const { pushManager } = await navigator.serviceWorker.ready
    await door.tellPhone(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey }))
  } else {
    const phone = await subscription()
    if (!phone) return
    await door.leavePhone(phone)
    await phone.unsubscribe()
  }
}
