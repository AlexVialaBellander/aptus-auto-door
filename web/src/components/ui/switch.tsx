import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

export function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring data-checked:border-foreground data-checked:bg-foreground",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-5.5 rounded-full bg-muted-foreground transition-transform data-checked:translate-x-5 data-checked:bg-background" />
    </SwitchPrimitive.Root>
  )
}
