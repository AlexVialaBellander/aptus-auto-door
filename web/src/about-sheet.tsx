import { useEffect, useState } from "react"

import { door, type About } from "@/lib/api"
import { when } from "@/lib/time"
import { Sheet } from "@/sheet"

const MADE_WITH = [
  ["Faces", "YuNet, LVFace-T"],
  ["Door", "Aptus"],
  ["Service", "Python, SQLite"],
  ["Page", "React, Base UI", "assets/licences.txt"],
  ["Paintings", "OpenAI"],
  ["Weather", "Open-Meteo", "https://open-meteo.com"],
  ["Sounds", "uisfx", "https://uisfx.com"],
] as const

/** How the door is doing, and what it is made of. */
export function AboutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [about, setAbout] = useState<About | null>(null)
  useEffect(() => {
    if (open) void door.about().then(setAbout, () => {})
  }, [open])
  const numbers = [
    [about?.opened, "Opened"],
    [about?.rang, "Rang"],
    [about?.face_ms, "ms a face"],
  ] as const
  return (
    <Sheet open={open} onClose={onClose} title="This door" text="The last 30 days">
      <dl className="grid grid-cols-3 gap-4">
        {numbers.map(([number, what]) => (
          <div key={what} className="flex flex-col-reverse">
            <dt className="text-xs/5 text-muted-foreground">{what}</dt>
            <dd className="text-3xl/10 font-semibold tabular-nums">{number ?? "–"}</dd>
          </div>
        ))}
      </dl>
      <dl className="grid gap-2 border-t pt-6 text-sm/6">
        {[...MADE_WITH, ["Runs on", about?.machine ?? ""], ["Up since", about ? when(about.since) : ""]].map(
          ([what, by, link]) => (
            <div key={what} className="flex justify-between gap-8">
              <dt className="text-muted-foreground">{what}</dt>
              <dd>
                {link ? (
                  <a
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-muted-foreground decoration-dotted underline-offset-4"
                  >
                    {by}
                  </a>
                ) : (
                  by
                )}
              </dd>
            </div>
          )
        )}
      </dl>
    </Sheet>
  )
}
