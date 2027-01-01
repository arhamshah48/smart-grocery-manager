import { formatQuantity } from "@/constants/units";
import { formatMoney } from "@/lib/utilities/money";
import type { RankedOffer } from "./compare";
import type { Pack } from "./pack";

/** The cheapest offer for something a household watches, at the last look. */
export interface WatchedOffer {
  store: string;
  product: string;
  price: number;
  pack?: Pack;
  currencyCode: string;
}

export interface PriceDrop {
  /** How much less it costs for the same amount, in whole percent. */
  percent: number;
  on: string;
}

/**
 * What one look is compared by with the next: the price of 100 g or 100 mL, so a smaller pack
 * doesn't look like a bargain. Without a size, the price is all there is.
 */
export function comparableValue({ price, per100 }: RankedOffer): {
  value: number;
  unit: "g" | "ml" | "each";
} {
  const value = per100 ?? { price, unit: "each" as const };
  return { value: Math.round(value.price * 10_000) / 10_000, unit: value.unit };
}

/** "$9.64 for 4.54 kg". A price says little without how much it buys. */
export function describePrice(
  { price, pack }: { price: number; pack?: Pack },
  currencyCode: string,
  locale: string,
): string {
  const money = formatMoney(price, currencyCode, locale);
  if (!pack) return money;
  return `${money} for ${pack.isEstimate ? "about " : ""}${formatQuantity(pack.quantity, pack.unit, locale)}`;
}
