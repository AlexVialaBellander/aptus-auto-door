import { cn } from "cn"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import { CodeEntry } from "@/code-entry"
import { BLUE, clock, Dots, Melting, type Paint } from "@/dots"
import { Street } from "@/entry"
import { smooth } from "@/light"
import { seconds, swingAt, TIMING, type Swing } from "@/swing"
import { Asking } from "./asking"
import { calm, Compare, Numbers, Weathers } from "./figures"
import { NoCode } from "./no-code"
import { Places } from "./places"
import { GUEST, OWNER, type Caller, type PretendDoor } from "./pretend"

const REPO = "https://github.com/AlexVialaBellander/aptus-auto-door"

export function Page({ door }: { door: PretendDoor }) {
  return (
    <main>
      <First door={door} />
      <Keys door={door} />
      <Ringing door={door} />
      <Spread
        title="512 numbers for a face"
        text={
          <>
            <p>
              A small model makes 512 numbers of every picture, nearly the same ones for the same person. Multiply them
              with the ones from the photo, add it all up, and that is the score.
            </p>
            <p>
              0.22 shows the name, 0.32 may open the door. It takes 22 milliseconds on a laptop, and no picture leaves
              your home. Maja was made by an image model. Real people score a little lower.
            </p>
          </>
        }
      >
        <Numbers />
      </Spread>
      <Spread
        title="Your own house, in the weather outside"
        text={
          <p>
            An image model paints your entrance from one photo, once for every season and weather. You see the one that
            fits right now. Press a strip.
          </p>
        }
      >
        <Weathers />
      </Spread>
      <Spread
        title="Snow falls behind the tree"
        text={
          <p>
            Another model guesses how near everything is. The lighter, the nearer. The tree is cut out of that, and
            every flake has a distance of its own. Drag the line.
          </p>
        }
      >
        <Compare under="snow" over="how/depth.webp" />
      </Spread>
      <Spread
        title="Drawn to scale, then painted"
        text={
          <>
            <p>
              Image models are good with light and bad with perspective. So the way up is built from boxes first, and
              the model paints over a picture of them. Every line stays where it was.
            </p>
            <p>
              <Out to={`${REPO}/blob/main/docs/paintings.md`}>How the paintings work</Out>
            </p>
          </>
        }
      >
        <Compare under="how/painted.webp" over="how/model.webp" />
      </Spread>
      <Spread
        title="It presses the button you would"
        text={
          <>
            <p>
              Aptus is the entry system in many Swedish apartment buildings. Residents can open the street door on its
              web page. A computer at your home logs in there and does the same.
            </p>
            <p>
              Another entry system, a smart lock, Home Assistant? Only one small file knows about Aptus.{" "}
              <Out to={`${REPO}#no-aptus-one-prompt`}>One prompt will probably do</Out>
            </p>
          </>
        }
      >
        <Asking />
      </Spread>
      <Spread
        title="A Raspberry Pi is enough"
        text={
          <>
            <p>
              One computer that is always on, and Docker. It downloads ready to run, and starts by itself after a power
              cut. No computer to spare? Then somewhere that keeps it running for you.
            </p>
            <p>When nobody rings it takes less than 1% of one core. It never needs a graphics card.</p>
          </>
        }
      >
        <Places />
      </Spread>
      <Spread
        title="No coding needed"
        text={
          <>
            <p>
              ChatGPT puts your door online for you, on the free plan of specific.dev. You don’t need a computer that is
              always on, only ChatGPT Plus or higher.
            </p>
            <p>Your Aptus password stays out of the chat. You type it on your own door’s page.</p>
          </>
        }
      >
        <NoCode />
      </Spread>
      <Last />
    </main>
  )
}

/** Words on the left, and one thing to look at on the right. On a phone, above each other. */
function Spread(props: { title: string; text: ReactNode; behind?: ReactNode; children: ReactNode; first?: boolean }) {
  const Title = props.first ? "h1" : "h2"
  return (
    <section className="wide:grid wide:min-h-svh wide:grid-cols-[30vw_1fr] wide:items-center wide:gap-[4vw] wide:pl-[6vw] relative overflow-hidden">
      {props.behind}
      <div className="wide:p-0 wide:text-[clamp(1rem,1.1vw,1.35rem)]/[1.7] wide:[&_p]:max-w-none relative grid gap-5 px-6 pt-16 pb-8 text-base/7 text-foreground/75 [&_h2]:max-w-xl [&_p]:max-w-lg">
        <Title
          className={cn(
            "font-semibold text-balance text-foreground",
            props.first
              ? "wide:text-[clamp(3rem,5.6vw,6.5rem)]/[1.05] text-5xl/12"
              : "wide:text-[clamp(1.75rem,2.7vw,3rem)]/[1.2] text-3xl/9"
          )}
        >
          {props.title}
        </Title>
        {props.text}
      </div>
      <div className="relative">{props.children}</div>
    </section>
  )
}

/** The street behind the words. On a phone it is only a hint of it, or the words are hard to read. */
function Behind({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={cn("absolute inset-0", className)}>
      {children}
      <div className="wide:bg-transparent wide:bg-linear-to-r wide:from-background wide:via-background/85 wide:via-25% wide:to-transparent wide:to-50% pointer-events-none absolute inset-0 bg-background/70" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-background to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-background to-transparent" />
    </div>
  )
}

function Out({ to, logo = false, children }: { to: string; logo?: boolean; children: string }) {
  return (
    <a href={to} className={cn("group text-foreground", logo && "inline-flex items-center gap-2.5")}>
      {logo && <GitHubLogo />}
      <span className="underline decoration-open decoration-2 underline-offset-4 group-hover:text-open">
        {children}
      </span>
    </a>
  )
}

/** Their own logo, as they draw it, and always white. */
function GitHubLogo() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className="size-[1.25em]">
      <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
    </svg>
  )
}

/** Another key in the same phone: the app starts again when what is after # changes. */
function hold({ contentWindow }: HTMLIFrameElement, key: string) {
  if (contentWindow && contentWindow.location.hash !== `#${key}`) contentWindow.location.hash = key
}

/** The app itself, in a frame. `holds` is the key it was opened with. */
function Phone({ holds, starts, whose }: { holds: string; starts?: string; whose: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [near, setNear] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [first] = useState(holds)
  useEffect(() => {
    const at = frame.current
    if (!at) return
    const watcher = new IntersectionObserver((all) => all.some((one) => one.isIntersecting) && setNear(true), {
      rootMargin: "100%",
    })
    watcher.observe(at)
    return () => watcher.disconnect()
  }, [])
  useEffect(() => {
    if (frame.current) hold(frame.current, holds)
  }, [holds])
  return (
    <figure className="grid shrink-0 snap-start gap-3">
      <div className="h-(--stage) w-(--phone) overflow-hidden rounded-[2.5rem] border bg-background">
        <iframe
          ref={frame}
          title={whose}
          src={near ? `phone.html${starts ? `?tab=${starts}` : ""}#${first}` : undefined}
          onLoad={({ currentTarget }) => currentTarget.src && setLoaded(true)}
          className={cn("size-full transition-opacity duration-700", !loaded && "opacity-0")} // it is white until then
        />
      </div>
      <figcaption className="text-center text-sm/6 text-foreground/75">
        <Melting>{whose}</Melting>
      </figcaption>
    </figure>
  )
}

const WIDE = window.matchMedia("(width >= 74rem)")

/** The street behind is what people without a key see. When the door opens, so does the house. */
function First({ door }: { door: PretendDoor }) {
  const [swing, setSwing] = useState<Swing | null>(null)
  const [painted, setPainted] = useState(false)
  useEffect(
    () =>
      door.when("opened", () => {
        if (!WIDE.matches || window.scrollY > window.innerHeight / 2) return
        const start = seconds()
        setSwing((last) => ({ start, from: last ? swingAt(last, start).turned : 0 }))
      }),
    [door]
  )
  useEffect(() => {
    if (!swing) return
    const lasts = TIMING.green + TIMING.opening + TIMING.open + TIMING.closing
    const fades = setTimeout(() => setPainted(false), (lasts + 1) * 1000)
    const over = setTimeout(() => setSwing(null), (lasts + 2.5) * 1000)
    return () => [fades, over].forEach(clearTimeout)
  }, [swing])
  return (
    <Spread
      first
      title="Aptus auto door"
      text={
        <>
          <p>Open your street door from your phone, see who is ringing, and lend out keys that run out.</p>
          <p className="wide:block hidden">This is the app itself, with a pretend door. Press Open.</p>
          <p className="wide:static absolute top-6 right-6">
            <Out to={REPO} logo>
              GitHub
            </Out>
          </p>
        </>
      }
      behind={
        <Behind className="wide:right-[-20vw] wide:left-[20vw]">
          <CodeEntry />
          <div data-on={painted || undefined} className="iris absolute inset-0">
            {swing && <Street scene={door.scene} swing={swing} onShown={() => setPainted(true)} />}
          </div>
        </Behind>
      }
    >
      <div className="wide:justify-start wide:[--stage:inherit] flex justify-center [--stage:max(27rem,100svh-16rem)]">
        <Phone holds={OWNER} whose="A pretend door" />
      </div>
    </Spread>
  )
}

function Keys({ door }: { door: PretendDoor }) {
  const [guest, setGuest] = useState({ secret: GUEST, name: "Pizza" })
  const theirs = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const stop = [
      door.when("sent", (secret) => {
        setGuest({ secret, name: door.nameOf(secret) })
        theirs.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" })
      }),
      door.when("ended", ({ secret }) => {
        const inside = theirs.current?.querySelector("iframe")?.contentWindow
        if (inside?.location.hash === `#${secret}`) inside.location.reload()
      }),
    ]
    return () => stop.forEach((off) => off())
  }, [door])
  return (
    <Spread
      title="A key is a link"
      text={
        <>
          <p>Press + to lend one, drag to when it ends, and send it. No app, no account.</p>
          <p>
            Someone is on their way with a pizza. Their key works for an hour and shows them the way up. Press it in the
            list to take it back.
          </p>
        </>
      }
    >
      <div className="wide:justify-start wide:gap-6 wide:px-0 wide:[--phone:min(24rem,27vw)] flex snap-x snap-mandatory scroll-px-6 [scrollbar-width:none] gap-4 overflow-x-auto px-6 [--phone:min(24rem,100vw-5.5rem)] md:justify-center">
        <Phone holds={OWNER} starts="keys" whose="Your phone" />
        <div ref={theirs}>
          <Phone
            holds={guest.secret}
            whose={guest.secret === GUEST ? "The courier's phone" : `${guest.name}'s phone`}
          />
        </div>
      </div>
    </Spread>
  )
}

const CALLERS: { who: Caller; says: string; picture: string | null }[] = [
  { who: "maja", says: "Maja", picture: "people/maja.jpg" },
  { who: "courier", says: "A courier", picture: "people/courier.jpg" },
  { who: "you", says: "You", picture: null },
]

function Ringing({ door }: { door: PretendDoor }) {
  const [problem, setProblem] = useState("")
  const [ringing, setRinging] = useState<Caller | null>(null)
  useEffect(() => door.when("rings", setRinging), [door])
  const phone = useRef<HTMLDivElement>(null)
  const ring = async (who: Caller) => {
    setProblem("")
    phone.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    await door.ring(who).catch(() => setProblem("No camera. Let one of the others ring."))
  }
  return (
    <Spread
      title="It knows who is ringing"
      text={
        <>
          <p>
            You see them live, wherever you are. Add a photo of someone and their name is there too, and for the ones
            you choose the door opens by itself.
          </p>
          <p className={cn(problem && "text-destructive")}>{problem || "Press someone, and they ring."}</p>
        </>
      }
    >
      <div className="wide:justify-start wide:px-0 flex flex-col-reverse gap-6 px-6 md:flex-row md:justify-center">
        <div ref={phone} className="flex justify-center">
          <Phone holds={OWNER} whose="Your phone" />
        </div>
        <div className="grid grid-cols-3 gap-3 md:h-(--stage) md:w-[min(14rem,17vw)] md:grid-cols-1 md:grid-rows-3">
          {CALLERS.map(({ who, says, picture }) => (
            <button
              key={who}
              type="button"
              data-answers
              aria-label={`${says}, rings`}
              onClick={() => void ring(who)}
              className={cn(
                "group relative aspect-3/4 min-h-0 cursor-pointer overflow-hidden rounded-3xl border text-left transition-colors duration-300 hover:border-open md:aspect-auto",
                who === ringing && "border-open"
              )}
            >
              {picture ? (
                <img
                  src={picture}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              ) : (
                <Dots paint={someone} className="absolute inset-0 h-full rounded-[inherit]" />
              )}
              <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-background/90 to-transparent p-4 pt-12 text-sm/5">
                <Melting left>{who === ringing ? "Ringing" : says}</Melting>
              </span>
            </button>
          ))}
        </div>
      </div>
    </Spread>
  )
}

/** Nobody yet: a head and shoulders, as the camera would see them. */
const someone: Paint = (x, y, cols, rows) => {
  const [across, down] = [(x - (cols - 1) / 2) / cols, y / rows]
  const head = Math.hypot(across / 0.2, (down - 0.38) / 0.19)
  const body = down > 0.62 ? Math.hypot(across / 0.42, (down - 1) / 0.36) : 2
  return [0.75 * smooth(1.08, 0.9, Math.min(head, body)), BLUE]
}

function Last() {
  return (
    <Spread
      title="Set up the door for your home"
      text={
        <>
          <p>
            Get the folder, open it in Claude Code, Codex or another coding agent, and say “set up the door for my
            home”. It asks for the rest.
          </p>
          <p>Have your Aptus login, a photo of the entrance and a computer that is always on.</p>
          <ToGitHub />
        </>
      }
      behind={
        <Behind className="wide:left-[8vw]">
          <CodeEntry locked />
        </Behind>
      }
    >
      <div className="wide:h-svh h-24" />
    </Spread>
  )
}

/** The one thing to press here, so its dots never rest: blue waves run out from the words. */
function ToGitHub() {
  const words = useRef<HTMLSpanElement>(null)
  const near = useRef(false)
  const light = useRef({ near: 0, at: 0 })
  const paint = useCallback<Paint>((x, y, cols, rows) => {
    const seconds = clock()
    const [across, down] = [Math.abs(x - (cols - 1) / 2), Math.abs(y - (rows - 1) / 2)]
    if (across * 8 < (words.current?.offsetWidth ?? 0) / 2 + 10 && down < 2.5) return null
    if (x === 0 && y === 0) {
      const passed = Math.min(0.1, seconds - light.current.at)
      light.current = {
        near: light.current.near + ((near.current ? 1 : 0) - light.current.near) * passed * 6,
        at: seconds,
      }
    }
    const waves = 0.5 + 0.5 * Math.sin(Math.hypot(across, down * 1.6) * 0.42 - (calm.matches ? 0 : seconds * 2.6))
    return [0.22 + 0.6 * waves ** 2 + 0.3 * light.current.near, BLUE]
  }, [])
  const comes = (on: boolean) => () => void (near.current = on)
  return (
    <a
      href={REPO}
      onPointerEnter={comes(true)}
      onPointerLeave={comes(false)}
      className="wide:h-28 relative mt-3 grid h-24 max-w-lg place-items-center rounded-2xl border border-open/60 bg-background text-foreground transition-colors hover:border-open"
    >
      <Dots paint={paint} live={() => true} className="absolute inset-0 h-full rounded-[inherit]" />
      <span ref={words} className="wide:text-xl relative inline-flex items-center gap-3 text-lg font-semibold">
        <GitHubLogo />
        Get it on GitHub
      </span>
    </a>
  )
}
