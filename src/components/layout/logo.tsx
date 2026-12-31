import { cn } from "@/lib/utilities/cn";

/** A jar with a date label. The same drawing as public/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#5b2750" />
      <path d="M10 6.5h12a1.5 1.5 0 0 1 1.5 1.5v1.5h-15V8A1.5 1.5 0 0 1 10 6.5Z" fill="#fff" />
      <path
        d="M9.5 11h13a2.5 2.5 0 0 1 2.5 2.5V23a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 7 23v-9.5A2.5 2.5 0 0 1 9.5 11Z"
        fill="#fff"
      />
      <path d="M7 15.5h18V21H7z" fill="#e3a93c" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-base font-semibold [font-stretch:108%]", className)}>
      <LogoMark />
      Smart Grocery Manager
    </span>
  );
}
