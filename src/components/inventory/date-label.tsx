import { describeDaysLeft } from "@/lib/utilities/calendar";
import { cn } from "@/lib/utilities/cn";
import type { Freshness } from "@/services/inventory/inventory-service";

const COLOURS: Record<Freshness, string> = {
  expired: "bg-expired-tint text-expired",
  // Best before is about quality, so it never gets the colour for expired.
  past_best_before: "bg-urgent-tint text-urgent",
  today: "bg-urgent-tint text-urgent",
  urgent: "bg-urgent-tint text-urgent",
  soon: "bg-soon-tint text-soon",
  // No strip while there is nothing to do, so the ones that matter stand out.
  fresh: "text-foreground",
  undated: "text-muted-foreground",
};

interface DateLabelProps {
  freshness: Freshness;
  daysLeft: number | null;
  className?: string;
}

/** The strip of tape on the jar: how long there is, coloured once it needs attention. */
export function DateLabel({ freshness, daysLeft, className }: DateLabelProps) {
  return (
    <span
      className={cn(
        "flex w-23 shrink-0 items-center px-3 text-sm font-semibold figures sm:w-27 sm:px-4",
        COLOURS[freshness],
        className,
      )}
    >
      {daysLeft === null ? "No date" : describeDaysLeft(daysLeft)}
    </span>
  );
}
