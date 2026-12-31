import type { MeasurementUnit } from "@/constants/units";
import { findSameProduct } from "@/lib/utilities/match-products";

export interface WantedItem {
  name: string;
  quantity?: number;
  unit?: MeasurementUnit;
}

/** How people write units on a list. Words for other languages can be added here. */
const UNIT_WORDS: Record<string, MeasurementUnit> = Object.fromEntries(
  (
    [
      ["g", "g gr gram grams"],
      ["kg", "kg kgs kilo kilos kilogram kilograms"],
      ["oz", "oz ounce ounces"],
      ["lb", "lb lbs pound pounds"],
      ["ml", "ml millilitre millilitres milliliter milliliters"],
      ["l", "l litre litres liter liters"],
      ["item", "x pc pcs piece pieces"],
    ] as const
  ).flatMap(([unit, words]) => words.split(" ").map((word) => [word, unit])),
);
const UNIT = Object.keys(UNIT_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");
const AMOUNT = String.raw`\d{1,5}(?:[.,]\d{1,3}|/\d{1,2})?`;

/** "2 kg apples", "2x milk", "3 avocados". Not "2% milk", which is a kind of milk. */
const AMOUNT_FIRST = new RegExp(`^(${AMOUNT})(?:\\s*(${UNIT})\\.?)?\\s+(?:of\\s+)?(\\S.*)$`, "i");
/** "Apples 2 kg", "milk 4L", "eggs x12". A bare number may be part of the name: "Vitamin D 1000". */
const UNIT_LAST = new RegExp(`^(.*\\S)\\s+(${AMOUNT})\\s*(${UNIT})\\.?$`, "i");
const TIMES_LAST = new RegExp(`^(.*\\S)\\s+x\\s*(${AMOUNT})$`, "i");

/** Between two digits a comma is part of the number: "1,5 kg potatoes". */
const BREAKS = /[;\n]|(?<!\d),|,(?!\d)/;

/** Reads what someone types into a list, such as "Milk, eggs, 2 kg apples". */
export function parseShoppingText(text: string): WantedItem[] {
  const items = new Map<string, WantedItem>();
  for (const part of text.split(BREAKS)) {
    const item = parseItem(part.trim().replace(/\s+/g, " "));
    const key = item.name.toLowerCase();
    if (key && !items.has(key)) items.set(key, item);
  }
  return [...items.values()];
}

/** Uses the household's own name for something, so "tomato" on the list is its Tomatoes. */
export function withOwnNames(items: WantedItem[], products: readonly { name: string }[]): WantedItem[] {
  return items.map((item) => {
    // Numbers are left out when names are compared, but "2% milk" isn't just any milk.
    const own = /\d/.test(item.name) ? undefined : findSameProduct(item.name, products);
    return own ? { ...item, name: own.name } : item;
  });
}

function parseItem(text: string): WantedItem {
  const [name, amount, unit] = splitAmount(text);
  const quantity = amount && readAmount(amount);
  if (!quantity) return { name: capitalise(text) };
  return { name: capitalise(name), quantity, unit: UNIT_WORDS[unit?.toLowerCase() ?? "x"] ?? "item" };
}

function splitAmount(text: string): [name: string, amount?: string, unit?: string] {
  const first = AMOUNT_FIRST.exec(text);
  if (first) return [first[3]!, first[1], first[2]];
  const last = UNIT_LAST.exec(text);
  if (last) return [last[1]!, last[2], last[3]];
  const times = TIMES_LAST.exec(text);
  return times ? [times[1]!, times[2]] : [text];
}

function readAmount(text: string): number {
  const [top, bottom] = text.replace(",", ".").split("/").map(Number);
  const amount = bottom === undefined ? top! : top! / bottom;
  return Number.isFinite(amount) ? Math.round(amount * 1000) / 1000 : 0;
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
