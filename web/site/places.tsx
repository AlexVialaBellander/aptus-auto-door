import { cn } from "cn"

const LEAST = [
  ["512 MB", "min. memory"],
  ["2 GB", "min. disk"],
  ["64-bit", "ARM or Intel"],
]

const PLACES = [
  { logo: "raspberrypi", name: "Raspberry Pi 4 or 5", why: "The one to buy, at 3 watts. A Zero is too small." },
  { logo: "docker", name: "A PC or a NAS", why: "Any that runs Docker." },
  { logo: "apple", name: "A Mac", why: "The only one that makes the Siri shortcut." },
  { logo: "specific", name: "specific.dev", why: "Free, and you need no computer of your own." },
  { logo: "hetzner", name: "A server at Hetzner", why: "About €6 a month, and you look after it." },
  { logo: "vercel", name: "Not Vercel", why: "It sleeps between visits. The door has to listen.", not: true },
  {
    logo: "cloudflare",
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
          {PLACES.map(({ logo, name, why, not }) => (
            <li
              key={name}
              className={cn(
                "wide:py-[1.3svh] flex items-center gap-5 border-t border-dotted border-foreground/25 py-3.5 md:gap-7",
                not && "[&_img]:opacity-50"
              )}
            >
              <img src={`logos/${logo}.svg`} alt="" className="size-7 shrink-0 object-contain md:size-8" />
              <div>
                <span className={cn("block text-sm/5 font-semibold md:text-base/6", not && "text-foreground/60")}>
                  {name}
                </span>
                <span className="block text-xs/5 text-foreground/60 md:text-sm/6">{why}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
