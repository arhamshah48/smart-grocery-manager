import type { MeasurementUnit } from "@/constants/units";
import { toCents } from "@/lib/utilities/money";

/** One line of a receipt or a shopping list, with the form's starting values. */
export interface SuggestedLine {
  itemId: string;
  /** Empty when someone has to choose. Nothing doubtful is decided for them. */
  action: "add" | "keep" | "";
  name: string;
  quantity: number | "";
  unit: MeasurementUnit;
  /** Nothing says how much this time, so the amount is the same as last time. */
  isGuess?: true;
  lineTotal: number | "";
  /** Empty unless the household has kept this product somewhere before. */
  locationId: string;
  categoryId: string;
  /** What a receipt really says, for lines that a computer read. */
  rawText?: string;
  isUncertain?: boolean;
}

/** Something that is in the inventory already, and when it was bought. */
export interface AddedAlready {
  productId: string;
  purchasedOn: string;
}

const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS;

/** Whether something in the inventory is probably the same purchase as this line. */
export function wasAddedAlready(
  productId: string | undefined,
  purchasedOn: string | null | undefined,
  addedAlready: AddedAlready[],
): boolean {
  if (!productId || !purchasedOn) return false;
  // Putting the shopping away after midnight is common enough to allow a day either side.
  return addedAlready.some(
    (added) => added.productId === productId && daysBetween(added.purchasedOn, purchasedOn) <= 1,
  );
}

/** Something on a shopping list, with the days it was written down and put in the basket. */
export interface WantedAlready {
  name: string;
  productId: string | null;
  addedOn: string;
  boughtOn: string | null;
}

/**
 * Whether saving a receipt takes this off a shopping list. Only says so beforehand: the database
 * decides, by the same rule, in `private.finish_items_bought`.
 */
export function comesOffList(
  line: { name: string; productId: string | undefined },
  purchasedOn: string | undefined,
  wanted: WantedAlready[],
): boolean {
  if (!purchasedOn) return false;
  const name = line.name.trim().toLowerCase();
  return wanted.some((item) => {
    const isSame =
      (item.productId !== null && item.productId === line.productId) || item.name.toLowerCase() === name;
    if (!isSame) return false;
    return item.boughtOn ? daysBetween(item.boughtOn, purchasedOn) <= 1 : item.addedOn <= purchasedOn;
  });
}

/**
 * How far the lines are from the total that was paid. Zero means they agree, positive means the
 * lines come to too much. Some countries print prices with the tax already in them, so agreeing
 * without the taxes counts too.
 */
export function compareWithTotal({ total, ...parts }: PurchaseParts & { total: number }): number {
  const { beforeTax, withTax } = addUp(parts);
  if (beforeTax === toCents(total)) return 0;
  return (withTax - toCents(total)) / 100;
}

/** What the lines and taxes come to, less any money off. */
export const sumOfParts = (parts: PurchaseParts) => addUp(parts).withTax / 100;

interface PurchaseParts {
  lines: number[];
  taxes: number[];
  discount: number;
}

function addUp({ lines, taxes, discount }: PurchaseParts) {
  const sum = (amounts: number[]) => amounts.reduce((cents, amount) => cents + toCents(amount), 0);
  const beforeTax = sum(lines) - toCents(discount);
  return { beforeTax, withTax: beforeTax + sum(taxes) };
}
