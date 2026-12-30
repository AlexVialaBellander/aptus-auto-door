import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

export function Input({ className, ...props }: InputPrimitive.Props) {
  return (
    <InputPrimitive
      className={cn(
        "h-14 w-full min-w-0 rounded-2xl border bg-transparent px-4 text-base outline-none select-text placeholder:text-muted-foreground focus:border-foreground/60",
        className
      )}
      {...props}
    />
  )
}
