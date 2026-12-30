import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cn } from "cn"

export function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return <TabsPrimitive.Root className={cn("flex flex-col", className)} {...props} />
}

export function TabsList({ className, ...props }: TabsPrimitive.List.Props) {
  return <TabsPrimitive.List className={cn("flex justify-around", className)} {...props} />
}

export function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      className={cn(
        "h-14 cursor-pointer rounded-2xl text-base whitespace-nowrap text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring max-[409px]:text-sm max-[359px]:text-xs data-active:font-semibold data-active:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel className={cn("flex-1 animate-in duration-300 outline-none fade-in", className)} {...props} />
  )
}
