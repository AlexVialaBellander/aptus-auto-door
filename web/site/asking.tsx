import { useCallback } from "react"

import { BLUE, GREEN, mixColor, useDrawing, WHITE } from "@/dots"
import { smooth } from "@/light"
import { calm } from "./figures"

type Color = typeof BLUE
type Message = {
  row: number
  from: number
  to: number
  says: string
  starts: number // seconds, like `lasts`
  lasts: number
  color: Color
  again?: boolean // five a second, until the call ends
}

const [WIDE, HIGH, GAP] = [800, 500, 8]
const AT = [9, 36, 69, 92].map((dots) => dots * GAP - 4)
const ROWS = [208, 248, 320, 360, 432, 472]
const NAMES = ["Your phone", "Door at home", "Aptus portal", "Street door"]
// # is a line, o something in it.
const ICONS = [
  [
    ".#####.",
    "#.....#",
    "#..o..#",
    "#.....#",
    "#.....#",
    "#.....#",
    "#.....#",
    "#.....#",
    "#.ooo.#",
    "#.....#",
    ".#####.",
  ],
  [
    ".....#.....",
    "....#.#....",
    "...#...#...",
    "..#.....#..",
    ".#.......#.",
    "#...ooo...#",
    "#...ooo...#",
    "#....o....#",
    "#...ooo...#",
    "#.........#",
    "###########",
  ],
  [
    ".###########.",
    "#..o.o.o....#",
    "#############",
    "#...........#",
    "#.oooooo....#",
    "#...........#",
    "#.oooo......#",
    "#...........#",
    "#.oooooooo..#",
    "#...........#",
    ".###########.",
  ],
  [
    "#########",
    ...Array<string>(4).fill("#.......#"),
    ...Array<string>(2).fill("#.....o.#"),
    ...Array<string>(4).fill("#.......#"),
  ],
]
const [PHONE, HOME, PORTAL, DOOR] = [0, 1, 2, 3]
const MESSAGES: Message[] = [
  { row: 0, from: PHONE, to: HOME, says: "Open, with your key", starts: 0.3, lasts: 0.8, color: BLUE },
  { row: 0, from: HOME, to: PORTAL, says: "/Lock/UnlockEntryDoor/6", starts: 1.1, lasts: 0.9, color: BLUE },
  { row: 0, from: PORTAL, to: DOOR, says: "Unlock", starts: 2, lasts: 0.7, color: BLUE },
  { row: 1, from: PORTAL, to: HOME, says: "“Dörren är upplåst”", starts: 2.8, lasts: 0.9, color: GREEN },
  { row: 1, from: HOME, to: PHONE, says: "The door is open", starts: 3.7, lasts: 0.8, color: GREEN },
  { row: 2, from: HOME, to: PORTAL, says: "/Lock/PollOngingCall", starts: 5, lasts: 0.9, color: BLUE },
  { row: 3, from: PORTAL, to: HOME, says: "Someone is ringing", starts: 5.9, lasts: 0.9, color: GREEN },
  {
    row: 4,
    from: HOME,
    to: PORTAL,
    says: "/Lock/WebCameraImageGrabber",
    starts: 7.1,
    lasts: 0.9,
    color: BLUE,
    again: true,
  },
  { row: 5, from: PORTAL, to: HOME, says: "A picture", starts: 7.6, lasts: 0.9, color: WHITE, again: true },
  {
    row: 5,
    from: HOME,
    to: PHONE,
    says: "The picture, and a name",
    starts: 8.1,
    lasts: 0.8,
    color: WHITE,
    again: true,
  },
]
const [LASTS, CALL_ENDS] = [11.2, 10.4]
const endOf = ({ starts, lasts, again }: Message) => (again ? CALL_ENDS : starts + lasts)
const GREY: Color = [143, 143, 143]
const ink = (color: Color) => `rgb(${color.map(Math.round).join(" ")})`

/** Who asks whom for what, when someone presses Open and when someone rings. */
export function Asking() {
  const draw = useCallback((pen: CanvasRenderingContext2D, wide: number, _high: number, seconds: number) => {
    const time = calm.matches ? 3.6 : seconds % LASTS
    const big = wide / WIDE
    const small = big < 0.75 // then there is only room for the words of one message
    pen.scale(big, big)
    const dot = (x: number, y: number, light: number, color: Color = WHITE) => {
      pen.fillStyle = `rgb(${color.join(" ")} / ${0.1 + 0.9 * light})`
      pen.beginPath()
      pen.arc(x, y, 0.8 + 1.7 * light, 0, 7)
      pen.fill()
    }
    const { fontFamily } = getComputedStyle(pen.canvas)
    const say = (words: string, x: number, y: number, size: number, color: string, weight = 400) => {
      pen.font = `${weight} ${size}px ${fontFamily}`
      pen.letterSpacing = `${size * 0.02}px`
      pen.fillStyle = color
      pen.fillText(words.startsWith("/") ? words : words.toUpperCase(), x, y)
    }
    pen.textAlign = "center"

    /** How much each of the four has to do right now. */
    const busy = AT.map((_, one) =>
      Math.max(
        ...MESSAGES.map((message) => {
          const { from, to, starts, lasts, again } = message
          const [ends, there] = [endOf(message), starts + lasts]
          const sends = smooth(starts - 0.25, starts, time) * (again ? 1 : 1 - smooth(starts + 0.3, starts + 0.9, time))
          const gets = smooth(there - 0.1, there + 0.1, time) * (1 - smooth(ends + 0.2, ends + 0.9, time))
          return Math.max(from === one ? sends * (1 - smooth(ends, ends + 0.5, time)) : 0, to === one ? gets : 0)
        })
      )
    )
    const open = smooth(2.65, 3.6, time) * (1 - smooth(8.4, 9.4, time))
    ICONS.forEach((rows, icon) =>
      rows.forEach((row, y) =>
        Array.from(row).forEach((mark, x) => {
          const at = [(AT[icon] ?? 0) + (x - (row.length - 1) / 2) * GAP, 36 + y * GAP] as const
          const work = busy[icon] ?? 0
          if (icon !== DOOR) {
            const blue = icon === HOME ? 1 : smooth(0.3, 0.6, work)
            if (mark === ".") dot(...at, 0)
            else
              dot(...at, (mark === "#" ? 0.45 : 0.55) + 0.4 * work, mark === "o" ? mixColor(WHITE, BLUE, blue) : WHITE)
            return
          }
          // The leaf turns at its left side, and the hall lights up behind it.
          if (mark === "#") return dot(...at, 0.75 + 0.25 * work, mixColor(WHITE, GREEN, open))
          const leaf = 1 - open * 0.72
          const handle = (y === 5 || y === 6) && Math.abs(x / 8 - 0.75 * leaf) < 0.07
          const lit = x / 8 > leaf ? open * (0.35 + 0.5 * (1 - Math.abs(y - 6) / 8)) : 0
          dot(...at, handle ? 0.9 : lit, lit > 0 && !handle ? GREEN : WHITE)
        })
      )
    )
    NAMES.forEach((name, one) => {
      if (!small) return say(name, AT[one] ?? 0, 152, 14, ink(WHITE), 600)
      const [first = "", ...rest] = name.split(" ")
      const lines = [first, rest.join(" ")]
      lines.forEach((line, at) => say(line, AT[one] ?? 0, 152 + at * 26, 22, ink(WHITE), 600))
    })
    for (const x of AT) for (let y = small ? 192 : 172; y <= 492; y += GAP) dot(x, y, 0.05)

    for (const message of MESSAGES) {
      const { row, from, to, says, starts, lasts, color, again } = message
      const [x, toX, y] = [AT[from] ?? 0, AT[to] ?? 0, ROWS[row] ?? 0]
      const many = Math.round(Math.abs(toX - x) / GAP)
      const ends = endOf(message)
      const on = smooth(starts - 0.1, starts + 0.15, time) * (1 - smooth(ends + 0.7, ends + 1.5, time))
      const sent = again ? Math.ceil((CALL_ENDS - starts - lasts) / 0.2) + 1 : 1
      for (let one = 1; one < many; one++) {
        let light = 0.05 + 0.1 * on
        for (let each = 0; each < sent; each++) {
          const head = (time - starts - each * 0.2) / lasts
          const behind = (head - one / many) * many
          if (head > 0 && behind > -1)
            light = Math.max(light, behind < 0 ? 1 + behind : Math.exp(-behind / (again ? 1.1 : 5)))
        }
        dot(x + Math.sign(toX - x) * one * GAP, y, Math.min(1, light), color)
      }
      const passed = time - starts - lasts
      dot(toX, y, passed < 0 ? 0.02 : again ? (time < ends ? 0.8 : 0.02) : Math.exp(-passed * 2), color)
      if (!small) say(says, (x + toX) / 2, y - 11, 12, ink(mixColor(GREY, WHITE, on)))
    }
    const now = MESSAGES.findLast(({ starts }) => starts - 0.1 < time)
    if (small && now) say(now.says, WIDE / 2, HIGH + 46, 28, ink(WHITE))
    if (!small) {
      pen.textAlign = "left"
      const beside = (AT[PORTAL] ?? 0) + 20
      say("Every 5 seconds", beside, 309, 12, ink(GREY))
      say("While they ring,", beside, 421, 12, ink(GREY))
      say("5 times a second", beside, 461, 12, ink(GREY))
    }
    return false
  }, [])
  return (
    <div className="wide:py-0 wide:pr-[6vw] wide:pl-0 px-6 pb-16">
      <canvas
        ref={useDrawing(draw, 30)}
        role="img"
        aria-label="Your phone asks the door service at home, that asks the Aptus portal, and that opens the street door"
        className="block aspect-[800/560] w-full max-w-5xl md:aspect-[800/500]"
      />
    </div>
  )
}
