import { toCents } from "@/lib/utilities/money";

/** Something typed or scanned rather than read from a receipt. */
export interface AddedByHand {
  productId: string;
  purchasedOn: string;
}

const DAY_MS = 86_400_000;

/** Whether something added by hand is probably the same purchase as the receipt. */
export function wasAddedByHand(
  productId: string | undefined,
  purchasedOn: string | null | undefined,
  addedByHand: AddedByHand[],
): boolean {
  if (!productId || !purchasedOn) return false;
  const day = Date.parse(purchasedOn);
  return addedByHand.some(
    (added) =>
      // Putting the shopping away after midnight is common enough to allow a day either side.
      added.productId === productId && Math.abs(Date.parse(added.purchasedOn) - day) <= DAY_MS,
  );
}

/**
 * How far the lines are from the total the receipt gives. Zero means they agree, positive means
 * the lines come to too much. Some countries print prices with the tax already in them, so
 * agreeing without the taxes counts too.
 */
export function compareWithTotal({
  lines,
  taxes,
  discount,
  total,
}: Record<"lines" | "taxes", number[]> & Record<"discount" | "total", number>): number {
  const sum = (amounts: number[]) => amounts.reduce((cents, amount) => cents + toCents(amount), 0);
  const beforeTax = sum(lines) - toCents(discount);
  if (beforeTax === toCents(total)) return 0;
  return (beforeTax + sum(taxes) - toCents(total)) / 100;
}
