import type { Box, Leaf, Spot } from "@/street"

export type Key = {
  id: number
  name: string
  home: boolean
  ends: number | null
  way: boolean // also shows the way up
  uses: number[] // when it opened the door, the newest first
  secret: string
}
/** The walk from the street door to the flat, over its own painting. door/home.py says what everything is. */
export type WayUp = {
  floor: string
  door: Leaf
  steps: { what: string; how: string; path: Spot[]; seconds: number; room: Box | null }[] // no path: the ride in the lift
  lift: {
    picture: Box
    at: Spot
    rises: number
    doors: Leaf
    buttons: string[][]
    start: string
    press: string
    panel: Spot
    sign: Spot
  } | null
}
export type Me = Key & {
  address: string
  link: string | null // where the door is reached from outside
  has_way: boolean
  way_up: WayUp | null // only for a key that shows it
  siri: boolean
  push_key: string
}
export type Call = { calling: false } | { calling: true; names: string[]; picture: boolean; let_in: boolean }
export type PastCall = { since: number; until: number; names: string[]; let_in: boolean; filmed: boolean }
export type Face = { name: string; photos: number; opens: boolean }
export type About = {
  opened: number // in the 30 days that calls are kept, by a key or a face
  rang: number
  face_ms: number | null // to find and match a face
  since: number
  machine: string
}
export type Scene = { painting: string; night: string; falling: "nothing" | "rain" | "snow"; weather: string }

/** Why the door won't have us: no key in the link, a key it never made, or one that has ended. */
export type Refusal =
  { key: "none" } | { key: "unknown" } | { key: "ended"; name: string; ended: number } | { key: "setup" } // nobody lives here yet, and this link may change that

// The part after # in the link is the key. Browsers never send that part to a server by themselves.
const secret = location.hash.slice(1)
window.addEventListener("hashchange", () => location.reload())

/** What the first visit asks for. door/setup.py keeps it. */
export type Login = { url: string; username: string; password: string }
export type Portal = { door: number; name: string }
export type Mine = { address: string; town: string; name: string }

let onRefused: (why: Refusal) => void = () => {}
export const whenRefused = (tell: typeof onRefused) => {
  onRefused = tell
}

async function ask(method: string, path: string, body?: BodyInit): Promise<Response> {
  const response = await fetch(path, {
    method,
    body,
    headers: { "x-door-key": secret },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null)
  if (response?.ok) return response
  const answer = (await response?.json().catch(() => null)) as ({ said?: string } & Refusal) | null | undefined
  if (response?.status === 401 && answer?.key) onRefused(answer)
  throw new Error(answer?.said ?? (navigator.onLine ? "Can't reach the door." : "You're offline."))
}

/** The door starts again when it knows who lives there. Answers once it takes the new key. */
async function takes(key: string) {
  for (;;) {
    const answer = await fetch("/me", { headers: { "x-door-key": key } }).catch(() => null)
    if (answer?.ok) return
    await new Promise((done) => setTimeout(done, 700))
  }
}

const get = async <T>(path: string) => (await (await ask("GET", path)).json()) as T
const blob = async (path: string) => (await ask("GET", path)).blob()
const file = async (path: string) => URL.createObjectURL(await blob(path))
const face = (name: string) => `/faces/${encodeURIComponent(name)}`

export const door = {
  tryLogin: async (login: Login) => {
    const answer = await ask("POST", "/setup/doors", JSON.stringify(login))
    return (await answer.json()) as Portal[]
  },
  moveIn: async (all: Login & Mine & { door: number }) => {
    const answer = await ask("POST", "/setup", JSON.stringify({ ...all, link: location.origin }))
    const { secret } = (await answer.json()) as { secret: string }
    await takes(secret)
    return secret
  },
  me: () => get<Me>("/me"),
  about: () => get<About>("/about"),
  open: () => ask("POST", "/open"),
  siri: () => blob("/siri"),
  scene: () => get<Scene>("/scene"),
  painting: async (name: string) => createImageBitmap(await blob(`/paintings/${name}`)),
  call: () => get<Call>("/call"),
  camera: () => file("/camera"),
  calls: () => get<PastCall[]>("/calls"),
  callPicture: (call: PastCall) => file(`/calls/${call.since}/picture`),
  callFilm: (call: PastCall) => file(`/calls/${call.since}/film`),
  forgetCall: (call: PastCall) => ask("DELETE", `/calls/${call.since}`),
  keys: () => get<Key[]>("/keys"),
  lend: async (key: Pick<Key, "name" | "ends" | "home" | "way">) => {
    const answer = await ask("POST", "/keys", JSON.stringify(key))
    return (await answer.json()) as Key
  },
  showWay: (id: number, way: boolean) => ask("PATCH", `/keys/${id}`, JSON.stringify({ way })),
  takeBack: (id: number) => ask("DELETE", `/keys/${id}`),
  tellPhone: (phone: PushSubscription) => ask("POST", "/phones", JSON.stringify(phone)),
  leavePhone: ({ endpoint }: PushSubscription) => ask("DELETE", "/phones", JSON.stringify({ endpoint })),
  faces: () => get<Face[]>("/faces"),
  facePhoto: (name: string, photo: number) => file(`${face(name)}/${photo}`),
  addFace: (name: string, photo: Blob) => ask("POST", face(name), photo),
  letFaceOpen: (name: string, opens: boolean) => ask("PATCH", face(name), JSON.stringify({ opens })),
  removePhoto: (name: string, photo: number) => ask("DELETE", `${face(name)}/${photo}`),
  forgetFace: (name: string) => ask("DELETE", face(name)),
}

export const words = (error: unknown) => (error instanceof Error ? error.message : String(error))
