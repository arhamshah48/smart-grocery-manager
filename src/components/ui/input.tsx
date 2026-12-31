import type { ComponentProps } from "react";
import { cn } from "@/lib/utilities/cn";

// 16px on small screens: anything smaller makes iOS zoom in when the field is focused.
const control =
  "h-11 w-full rounded-control border border-input bg-card px-3 text-[1rem] text-foreground transition-colors placeholder:text-muted-foreground disabled:opacity-60 aria-invalid:border-destructive lg:h-9 lg:text-sm";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

/** The browser's own menu, which is the easiest to use on a phone and with a keyboard. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(control, "appearance-none select-chevron pr-9", className)} {...props} />;
}
