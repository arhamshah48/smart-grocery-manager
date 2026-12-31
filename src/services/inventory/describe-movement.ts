import { formatQuantity } from "@/constants/units";
import type { Movement } from "./inventory-service";

const REASONS: Record<string, string> = {
  past_date: "past its date",
  spoiled: "it spoiled",
  unwanted: "nobody wanted it",
};

/** Written to follow the person's name: "Priya used 0.5 L". */
export function describeMovement(movement: Movement, locale: string): string {
  const { kind, quantityChange, quantityAfter, unit, toLocationName, reason, isUndo } = movement;
  const amount = formatQuantity(Math.abs(quantityChange), unit, locale);
  const after = formatQuantity(quantityAfter, unit, locale);

  if (isUndo) {
    if (kind === "added") return "took back what was just added";
    if (kind === "transferred") return `moved it back to ${toLocationName}`;
    if (kind === "adjusted") return `changed the amount back to ${after}`;
    return `put back ${amount}`;
  }
  switch (kind) {
    case "added":
      return `added ${amount}`;
    case "consumed":
      return quantityAfter === 0 ? `used the last ${amount}` : `used ${amount}, leaving ${after}`;
    case "discarded": {
      const why = reason ? REASONS[reason] : undefined;
      return `threw out ${amount}${why ? ` (${why})` : ""}`;
    }
    case "adjusted":
      return reason === "mistake" ? "removed it, added by mistake" : `corrected the amount to ${after}`;
    case "transferred":
      return quantityChange === 0
        ? `moved it to ${toLocationName}`
        : quantityChange < 0
          ? `moved ${amount} to ${toLocationName}`
          : `started a separate ${amount} in ${toLocationName}`;
  }
}
