import { askInstead, GUEST, type PretendDoor } from "./pretend"

declare global {
  interface Window {
    door?: PretendDoor // on the page around the phones, so they all have the same one
  }
}

/** The app itself, on a phone in the page. Only what it asks the door goes to the pretend one, and what a page in a page
 *  can't do is answered here. The part after # is the key and the part after ? the tab it starts on. */
const door = window.parent.door
if (window.parent === window || !door) location.replace("./")
else {
  const frame = window.frameElement
  const seen = () => {
    const box = frame?.getBoundingClientRect()
    return box !== undefined && box.bottom > 0 && box.top < window.parent.innerHeight
  }
  // Phones that are out of sight don't ring.
  askInstead(door, location.hash.slice(1), (path) =>
    path === "/call" && !seen() ? Response.json({ calling: false }) : null
  )

  const share = async ({ url = "" }: ShareData) => door.tell("sent", url.split("#")[1] ?? GUEST)
  Object.defineProperty(navigator, "share", { value: share })

  // Notifications can be switched on, but nothing is asked and none come.
  let told: { endpoint: string; unsubscribe: () => Promise<void> } | null = null
  const pushManager = {
    getSubscription: async () => told,
    subscribe: async () => (told = { endpoint: "pretend", unsubscribe: async () => void (told = null) }),
  }
  const worker = Object.assign(new EventTarget(), {
    ready: Promise.resolve({ pushManager }),
    register: async () => {},
    getRegistration: async () => ({ pushManager }),
  })
  Object.defineProperty(navigator, "serviceWorker", { value: worker })
  Object.defineProperty(window, "PushManager", { value: {}, configurable: true })
  Object.defineProperty(window, "Notification", {
    value: { permission: "granted", requestPermission: async () => "granted" },
  })

  void import("@/main").then(() => {
    const starts = new URLSearchParams(location.search).get("tab")
    if (!starts) return
    const look = new MutationObserver(() => {
      const tab = [...document.querySelectorAll<HTMLElement>("[role=tab]")].find(
        (one) => one.innerText.toLowerCase() === starts
      )
      if (!tab) return
      look.disconnect()
      tab.click()
    })
    look.observe(document.body, { childList: true, subtree: true })
  })
}
