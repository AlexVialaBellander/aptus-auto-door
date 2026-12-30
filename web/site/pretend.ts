import type { About, Call, Face, Key, PastCall, Scene, WayUp } from "@/lib/api"
import home from "./home.json"

/** What the app gets from door/app.py, answered here in the page instead, so anyone can try it. The door is a pretend
 *  one, the people are made up, and it all starts over when you leave. */

export type Caller = "maja" | "courier" | "you"
export type Tells = {
  opened: Key
  sent: string // the secret in the link
  ended: Key
  rings: Caller | null
}
type File = string | Blob // a path, or what was made here
type Kept = Omit<PastCall, "filmed"> & { picture: File; film: File | Promise<Blob> }
type Ringing = { since: number; names: string[]; letIn: boolean; film: HTMLVideoElement; hangUp: () => void }
type Person = { name: string; photos: File[]; opens: boolean }

const [MINUTE, HOUR, DAY] = [60, 3600, 86_400]
const ENOUGH = 25 // seconds, for someone who isn't let in
const COMES_IN = 3.5 // seconds from the door opening until the call ends
const CAMERA = [576, 704] as const // pixels, as big as the real one's

export const OWNER = "anna"
export const GUEST = "pizza"

const seconds = () => Math.floor(Date.now() / 1000)
const wait = (time: number) => new Promise((done) => setTimeout(done, time * 1000))
const said = (words: string, status: number, more = {}) => Response.json({ said: words, ...more }, { status })
const done = (status = 204) => new Response(null, { status })
const send = async (file: File) => (typeof file === "string" ? fetch(file) : new Response(file))

export const WEATHERS = {
  spring: { painting: "spring-sun", night: "spring-night", falling: "nothing", weather: "13° and sunny" },
  summer: { painting: "summer-sun", night: "summer-night", falling: "nothing", weather: "24° and sunny" },
  autumn: { painting: "autumn-wet", night: "autumn-night", falling: "rain", weather: "9° and raining" },
  winter: { painting: "snow-grey", night: "snow-night", falling: "snow", weather: "-2° and snowing" },
  night: { painting: "snow-night", night: "snow-night", falling: "snow", weather: "-4° and snowing" },
} as const satisfies Record<string, Scene>

/** Months and hours of the one looking, so it is dark here when it is dark there. */
function outside(): Scene {
  const [month, hour] = [new Date().getMonth(), new Date().getHours()]
  if (month < 2 || month > 10) return hour > 8 && hour < 16 ? WEATHERS.winter : WEATHERS.night
  return month < 5 ? WEATHERS.spring : month < 8 ? WEATHERS.summer : WEATHERS.autumn
}

export class PretendDoor {
  readonly scene = outside()
  private readonly now = seconds()
  private readonly keys: Key[] = [
    this.key(OWNER, "Anna", null, { home: true, way: true, uses: [3 * HOUR, DAY + 2 * HOUR, 2 * DAY + 3 * HOUR] }),
    this.key(GUEST, "Pizza", this.now + HOUR - 1, { way: true }),
    this.key("maja", "Maja", null, { home: true, uses: [5 * HOUR, DAY + HOUR, 3 * DAY] }),
    this.key("oskar", "Oskar", null, { uses: [2 * DAY + 4 * HOUR] }),
    this.key("elsa", "Elsa", this.now + 3 * DAY, { uses: [4 * HOUR, DAY + 5 * HOUR] }),
  ]
  private people: Person[] = [
    { name: "Anna", photos: ["people/anna-0.jpg"], opens: false },
    { name: "Elsa", photos: ["people/elsa-0.jpg"], opens: false },
    { name: "Maja", photos: ["people/maja-0.jpg", "people/maja-1.jpg", "people/maja-2.jpg"], opens: true },
  ]
  private calls: Kept[] = [
    this.kept("maja", ["Maja"], 2 * HOUR, 9, true),
    this.kept("courier", [], DAY + 80 * MINUTE, 14, false),
    this.kept("oskar", ["Oskar"], 2 * DAY + 3 * HOUR, 11, false),
    this.kept("elsa", ["Elsa"], 4 * DAY + 5 * HOUR, 16, false),
  ]
  private ringing: Ringing | null = null
  private readonly ears: { [Tell in keyof Tells]: Set<(what: Tells[Tell]) => void> } = {
    opened: new Set(),
    sent: new Set(),
    ended: new Set(),
    rings: new Set(),
  }

  /** Answers a function that stops listening. */
  when<Tell extends keyof Tells>(happens: Tell, hear: (what: Tells[Tell]) => void): () => void {
    this.ears[happens].add(hear)
    return () => void this.ears[happens].delete(hear)
  }
  tell<Tell extends keyof Tells>(happens: Tell, what: Tells[Tell]) {
    this.ears[happens].forEach((hear) => hear(what))
  }

  readonly nameOf = (secret: string) => this.keys.find((key) => key.secret === secret)?.name ?? ""

  /** Somebody presses the bell. `you` is whoever sits at this computer, if they say yes to the camera. */
  async ring(caller: Caller): Promise<void> {
    const film = document.createElement("video")
    ;[film.muted, film.playsInline, film.loop] = [true, true, true]
    const stream =
      caller === "you" ? await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } }) : null
    if (stream) film.srcObject = stream
    else film.src = `people/${caller}.mp4`
    await film.play()
    this.ringing?.hangUp()

    const since = seconds()
    const picture = await photo(film)
    const recorded = stream ? record(stream) : null
    const known = this.people.find(({ name }) => caller === "maja" && name === "Maja")
    const later: ReturnType<typeof setTimeout>[] = []
    const call: Ringing = {
      since,
      names: [],
      letIn: false,
      film,
      hangUp: () => {
        if (this.ringing !== call) return
        this.ringing = null
        this.tell("rings", null)
        later.forEach(clearTimeout)
        const { names, letIn } = call
        const kept = recorded?.() ?? `people/${caller}.mp4`
        this.calls.unshift({ since, until: seconds(), names, let_in: letIn, picture, film: kept })
        film.pause()
        stream?.getTracks().forEach((track) => track.stop())
      },
    }
    this.ringing = call
    this.tell("rings", caller)
    later.push(setTimeout(call.hangUp, ENOUGH * 1000))
    if (!known) return
    later.push(setTimeout(() => (call.names = [known.name]), 2400))
    if (!known.opens) return
    later.push(
      setTimeout(() => (call.letIn = true), 4000),
      setTimeout(call.hangUp, 8000)
    )
  }

  async answer(method: string, path: string, secret: string, body: BodyInit | null = null): Promise<Response> {
    const key = this.keys.find((one) => one.secret === secret)
    if (!key) return said("This key doesn't work.", 401, { key: secret ? "unknown" : "none" })
    if (key.ends && key.ends <= seconds())
      return said("This key has ended.", 401, { key: "ended", name: key.name, ended: key.ends })
    const [what = "", which = "", part = ""] = path.split("/").slice(1).map(decodeURIComponent)
    if (!key.home && !["me", "open", "siri", "scene", "paintings"].includes(what))
      return said("This key only opens the door.", 403)

    switch (`${method} ${what}`) {
      case "GET me":
        return Response.json({
          ...key,
          address: "Home",
          link: "https://your-door.example",
          has_way: true,
          way_up: key.way ? (home.way as unknown as WayUp) : null,
          siri: key.ends === null,
          push_key: "",
        })
      case "POST open":
        await wait(0.9)
        key.uses.unshift(seconds())
        this.tell("opened", key)
        if (key.home && this.ringing) setTimeout(this.ringing.hangUp, COMES_IN * 1000)
        return Response.json({ said: "The door is open." })
      case "GET siri":
        return said("Not with a pretend door", 409)
      case "GET scene":
        return Response.json(this.scene)
      case "GET paintings":
        return fetch(`home/${which}.webp`)
      case "GET about":
        return Response.json(this.about())
      case "GET call":
        return Response.json(this.call())
      case "GET camera":
        return this.ringing ? new Response(await photo(this.ringing.film)) : said("No picture right now.", 404)
      case "GET calls": {
        const call = this.calls.find(({ since }) => since === Number(which))
        if (which)
          return call ? send(await (part === "film" ? call.film : call.picture)) : said("Not here any more.", 404)
        const past: PastCall[] = this.calls.map(({ since, until, names, let_in }) => ({
          since,
          until,
          names,
          let_in,
          filmed: true,
        }))
        return Response.json(past)
      }
      case "DELETE calls":
        this.calls = this.calls.filter(({ since }) => since !== Number(which))
        return done()
      case "GET keys":
        return Response.json(this.keys)
      case "POST keys": {
        const made = JSON.parse(String(body)) as Pick<Key, "name" | "ends" | "home" | "way">
        const lent: Key = { ...made, id: this.keys.length + 1, uses: [], secret: crypto.randomUUID() }
        this.keys.push(lent)
        return Response.json(lent, { status: 201 })
      }
      case "PATCH keys":
      case "DELETE keys": {
        const held = this.keys.find(({ id }) => id === Number(which))
        if (!held) return done()
        if (method === "PATCH") held.way = (JSON.parse(String(body)) as Pick<Key, "way">).way
        else {
          held.ends = seconds()
          this.tell("ended", held)
        }
        return done()
      }
      case "GET faces": {
        const person = this.people.find(({ name }) => name === which)
        if (which) return send(person?.photos[Number(part)] ?? new Blob())
        const faces: Face[] = this.people.map(({ name, photos, opens }) => ({ name, photos: photos.length, opens }))
        return Response.json(faces)
      }
      case "POST faces": {
        const added = body instanceof Blob ? body : await new Response(body).blob()
        const person = this.people.find(({ name }) => name === which)
        if (person) person.photos.push(added)
        else
          this.people = [...this.people, { name: which, photos: [added], opens: false }].sort((a, b) =>
            a.name.localeCompare(b.name)
          )
        return done(201)
      }
      case "PATCH faces":
        for (const person of this.people)
          if (person.name === which) person.opens = (JSON.parse(String(body)) as Pick<Face, "opens">).opens
        return done()
      case "DELETE faces":
        if (part) this.people.find(({ name }) => name === which)?.photos.splice(Number(part), 1)
        else this.people = this.people.filter(({ name }) => name !== which)
        return done()
      case "POST phones":
      case "DELETE phones":
        return done()
      default:
        return said("Not here.", 404)
    }
  }

  private call(): Call {
    const now = this.ringing
    return now ? { calling: true, names: now.names, picture: true, let_in: now.letIn } : { calling: false }
  }

  private about(): About {
    const opened = this.keys.flatMap(({ uses }) => uses).length + this.calls.filter(({ let_in }) => let_in).length
    return { opened, rang: this.calls.length, face_ms: 22, since: this.now - 6 * DAY, machine: "Apple M1 Pro" }
  }

  /** `uses` are how many seconds ago. */
  private key(secret: string, name: string, ends: number | null, more: Partial<Key> = {}): Key {
    const id = [OWNER, GUEST, "maja", "oskar", "elsa"].indexOf(secret) + 1
    return {
      id,
      name,
      ends,
      home: false,
      way: false,
      secret,
      ...more,
      uses: (more.uses ?? []).map((ago) => this.now - ago),
    }
  }

  private kept(who: string, names: string[], ago: number, long: number, letIn: boolean): Kept {
    const since = this.now - ago
    return { since, until: since + long, names, let_in: letIn, picture: `people/${who}.jpg`, film: `people/${who}.mp4` }
  }
}

/** From now on, what this page asks the door goes to the pretend one. */
export function askInstead(
  door: PretendDoor,
  secret: string,
  answerFirst: (path: string) => Response | null = () => null
) {
  const real = window.fetch.bind(window)
  window.fetch = async (what, { method = "GET", body } = {}) => {
    if (typeof what !== "string" || !what.startsWith("/")) return real(what, { method, body })
    return answerFirst(what) ?? door.answer(method, what, secret, body)
  }
}

/** What the camera sees now, cut to the shape of the real one. */
async function photo(film: HTMLVideoElement): Promise<Blob> {
  const [wide, high] = CAMERA
  const drawn = new OffscreenCanvas(wide, high)
  const big = Math.max(wide / film.videoWidth, high / film.videoHeight)
  const [across, down] = [film.videoWidth * big, film.videoHeight * big]
  drawn.getContext("2d")?.drawImage(film, (wide - across) / 2, (high - down) / 2, across, down)
  return drawn.convertToBlob({ type: "image/jpeg", quality: 0.85 })
}

/** Keeps the film, only here in the page. Answers how to stop. */
function record(stream: MediaStream): () => Promise<Blob> {
  const recorder = new MediaRecorder(stream)
  const parts: Blob[] = []
  const film = new Promise<Blob>((ready) => {
    recorder.ondataavailable = ({ data }) => parts.push(data)
    recorder.onstop = () => ready(new Blob(parts, { type: recorder.mimeType }))
  })
  recorder.start()
  return () => {
    recorder.stop()
    return film
  }
}
