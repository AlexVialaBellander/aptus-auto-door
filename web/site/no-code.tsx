import { useEffect, useState } from "react"

import { DotButton } from "@/dots"

/** What to paste. Everything ChatGPT has to know is in docs/online.md, so this never gets old. The README has it too. */
const PROMPT =
  "Put my street door online with https://github.com/AlexVialaBellander/aptus-auto-door. Follow docs/online.md in it. I can't code, so do everything yourself and tell me in plain words what I have to do."

const STEPS = [
  { picture: "codex", says: "Switch ChatGPT to Codex." },
  { picture: "paste", says: "Paste the prompt." },
  { picture: "sign-in", says: "Sign in at specific.dev." },
  { picture: "login", says: "Log in and get your key." },
]

const WITH = [
  { logo: "chatgpt", to: "https://chatgpt.com", name: "Set up by ChatGPT", needs: "Needs Plus or higher." },
  { logo: "specific", to: "https://specific.dev", name: "Hosted by specific.dev", needs: "Their free plan is enough." },
]

/** What it does, and who does it. */
export function NoCodeText() {
  return (
    <>
      <p>Paste this prompt into ChatGPT and it puts your door online. You don’t need a computer that is always on.</p>
      <p>You get a link to your door. Your Aptus password goes in there, not in the chat.</p>
      <ul className="mt-1 grid gap-5">
        {WITH.map(({ logo, to, name, needs }) => (
          <li key={logo}>
            <a href={to} className="group flex items-center gap-5">
              <img src={`logos/${logo}.svg`} alt="" className="size-8 shrink-0 object-contain" />
              <span>
                <span className="block text-base/6 font-semibold text-foreground underline decoration-open decoration-2 underline-offset-4 group-hover:text-open">
                  {name}
                </span>
                <span className="mt-1 block text-sm/6 text-foreground/60">{needs}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}

/** For people who can't code: a prompt to paste into ChatGPT, and what happens then. */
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
        <div className="grid min-w-0 gap-5 rounded-2xl border border-open/60 bg-muted p-5">
          <p className="wide:w-0 wide:min-w-full text-sm/6 wrap-anywhere">{PROMPT}</p>
          <DotButton
            state={copied ? "done" : "idle"}
            onClick={() => void navigator.clipboard.writeText(PROMPT).then(() => setCopied(true))}
          >
            {copied ? "Copied" : "Copy the prompt"}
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
