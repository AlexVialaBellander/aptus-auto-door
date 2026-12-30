import { cn } from "cn"

const LEAST = [
  ["1 GB", "min. memory"],
  ["2 GB", "min. disk"],
  ["64-bit", "ARM or Intel"],
]

/** docs/hosting.md says which times are measured, and how the others were worked out. */
const PLACES = [
  { name: "Raspberry Pi 5", why: "The one to buy. It draws 3 watts.", face: "0.1 s" },
  { name: "Raspberry Pi 4", why: "Just as good, if you have one.", face: "0.2 s" },
  { name: "A PC or a NAS", why: "Any that runs Docker. A small NAS is slower.", face: "0.03 s" },
  { name: "A Mac", why: "The only one that makes the Siri shortcut.", face: "0.03 s" },
  { name: "specific.dev", why: "No computer of your own. The free plan has enough memory.", face: "0.4 s" },
  { name: "A rented server", why: "€6 a month, and you look after it.", face: "0.05 s" },
  { name: "Vercel or Cloudflare", why: "They sleep and forget. The door has to listen and remember." },
  { name: "Raspberry Pi Zero", why: "Half a gigabyte of memory is too little." },
]

/** What it needs at least, and where to run it. docs/pictures/places.webp is a picture of this. */
export function Places() {
  return (
    <div className="wide:h-(--stage) wide:px-0 wide:pr-[6vw] grid content-center px-6">
      <div id="places" className="wide:gap-[4svh] grid max-w-3xl gap-8">
        <dl className="grid grid-cols-3 gap-4">
          {LEAST.map(([much, what]) => (
            <div key={what} className="flex flex-col-reverse justify-end">
              <dt className="text-xs/5 text-foreground/60 md:text-sm/6">{what}</dt>
              <dd className="text-xl/8 font-semibold whitespace-nowrap md:text-4xl/12">{much}</dd>
            </div>
          ))}
        </dl>
        <table className="w-full text-left">
          <thead>
            <tr className="text-xs/5 text-foreground/60 md:text-sm/6 [&_th]:pb-2 [&_th]:font-normal">
              <th>Where</th>
              <th className="text-right whitespace-nowrap">Knows a face in</th>
            </tr>
          </thead>
          <tbody>
            {PLACES.map(({ name, why, face }) => (
              <tr key={name} className="wide:[&_td]:py-[1svh] border-t border-dotted border-foreground/25 [&_td]:py-3">
                <td className="pr-4">
                  <span className={cn("block text-sm/5 font-semibold md:text-base/6", !face && "text-foreground/60")}>
                    {name}
                  </span>
                  <span className="block text-xs/5 text-foreground/60 md:text-sm/6">{why}</span>
                </td>
                <td
                  className={cn(
                    "text-right align-top text-sm/5 font-semibold whitespace-nowrap tabular-nums md:text-base/6",
                    !face && "text-foreground/60"
                  )}
                >
                  {face ?? "No"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
