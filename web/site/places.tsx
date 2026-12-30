import { cn } from "cn"

const GUIDE = "https://github.com/AlexVialaBellander/aptus-auto-door/blob/main/docs/hosting.md"

const LEAST = [
  ["512 MB", "min. memory"],
  ["2 GB", "min. disk"],
  ["64-bit", "ARM or Intel"],
]

const PLACES: { logo: string; to: string; name: string; why: string; not?: true }[] = [
  {
    logo: "raspberrypi",
    to: "on-a-raspberry-pi",
    name: "Raspberry Pi 4 or 5",
    why: "The one to buy, at 3 watts. A Zero is too small.",
  },
  { logo: "docker", to: "on-a-pc-or-a-nas-with-docker", name: "A PC or a NAS", why: "Any that runs Docker." },
  { logo: "apple", to: "on-a-mac", name: "A Mac", why: "The only one that makes the Siri shortcut." },
  { logo: "specific", to: "on-specificdev", name: "specific.dev", why: "Free, and you need no computer of your own." },
  {
    logo: "hetzner",
    to: "on-a-server-at-hetzner",
    name: "A server at Hetzner",
    why: "About €6 a month, and you look after it.",
  },
  {
    logo: "vercel",
    to: "not-on-vercel-or-cloudflare",
    name: "Not Vercel",
    why: "It sleeps between visits. The door has to listen.",
    not: true,
  },
  {
    logo: "cloudflare",
    to: "not-on-vercel-or-cloudflare",
    name: "Not Cloudflare",
    why: "It forgets its disk when it sleeps, and your keys with it.",
    not: true,
  },
]

/** What it needs at least, and where to run it. docs/pictures/places.webp is a picture of this. */
export function Places() {
  return (
    <div className="wide:h-(--stage) wide:px-0 wide:pr-[6vw] grid content-center px-6">
      <div id="places" className="wide:gap-[5svh] grid max-w-3xl gap-8">
        <dl className="grid grid-cols-3 gap-4">
          {LEAST.map(([much, what]) => (
            <div key={what} className="flex flex-col-reverse justify-end">
              <dt className="text-xs/5 text-foreground/60 md:text-sm/6">{what}</dt>
              <dd className="text-xl/8 font-semibold whitespace-nowrap md:text-4xl/12">{much}</dd>
            </div>
          ))}
        </dl>
        <ul>
          {PLACES.map(({ logo, to, name, why, not }) => (
            <li key={name} className="border-t border-dotted border-foreground/25">
              <a
                href={`${GUIDE}#${to}`}
                className={cn(
                  "group wide:py-[1.3svh] flex items-center gap-5 py-3.5 md:gap-7",
                  not && "[&_img]:opacity-50"
                )}
              >
                <img src={`logos/${logo}.svg`} alt="" className="size-7 shrink-0 object-contain md:size-8" />
                <span>
                  <span
                    className={cn(
                      "text-sm/5 font-semibold underline decoration-open decoration-2 underline-offset-4 group-hover:text-open md:text-base/6",
                      not && "text-foreground/60 decoration-open/50"
                    )}
                  >
                    {name}
                  </span>
                  <span className="mt-1 block text-xs/5 text-foreground/60 md:text-sm/6">{why}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
