import Image from "next/image";
import { cn } from "@/lib/utilities/cn";

/** The house and cart, on a white tile so the dark greens stay visible in dark mode. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/icon.svg"
      alt=""
      width={32}
      height={32}
      unoptimized
      priority
      className={cn("size-8", className)}
    />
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
