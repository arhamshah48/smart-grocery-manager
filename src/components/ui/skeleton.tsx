import { cn } from "@/lib/utilities/cn";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-control bg-muted", className)} />;
}
