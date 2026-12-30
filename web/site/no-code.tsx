import { useEffect, useState } from "react"

import { DotButton } from "@/dots"

/** What to paste. Everything ChatGPT has to know is in docs/online.md, so this never gets old. The README has it too. */
const PROMPT =
  "Put my street door online with https://github.com/AlexVialaBellander/aptus-auto-door. Follow docs/online.md in it. I can't code, so do everything yourself and tell me in plain words what I have to do."

const STEPS = [
  { picture: "codex", says: "Switch ChatGPT to Codex." },
  { picture: "sign-in", says: "Paste it and sign in." },
  { picture: "login", says: "Open your link and log in." },
  { picture: "key", says: "Scan your key." },
]

/** For people who can't code: a sentence to paste into ChatGPT, and what happens then. */
export function NoCode() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const over = setTimeout(() => setCopied(false), 2500)
    return () => clearTimeout(over)
  }, [copied])
  return (
    <div className="wide:h-(--stage) wide:px-0 wide:pr-[6vw] grid grid-cols-[minmax(0,1fr)] content-center px-6">
      <div className="wide:w-fit wide:gap-[4svh] grid min-w-0 gap-8">
        <div className="grid min-w-0 gap-4 md:grid-cols-[1fr_12rem] md:items-center md:gap-6">
          <p className="wide:w-0 wide:min-w-full text-sm/6 wrap-anywhere text-foreground/75">{PROMPT}</p>
          <DotButton
            state={copied ? "done" : "idle"}
            onClick={() => void navigator.clipboard.writeText(PROMPT).then(() => setCopied(true))}
          >
            {copied ? "Copied" : "Copy this"}
          </DotButton>
        </div>
        <ol className="wide:gap-y-[3svh] grid gap-x-6 gap-y-8 md:grid-cols-2">
          {STEPS.map(({ picture, says }, one) => (
            <li key={picture} className="grid content-start gap-3">
              <img
                src={`no-code/${picture}.webp`}
                alt=""
                loading="lazy"
                className="wide:h-[24svh] wide:w-auto aspect-[10/7] w-full rounded-2xl border"
              />
              <p className="text-sm/6">
                {one + 1}. {says}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
