import type { MeasurementUnit } from "@/constants/units";

/** How much a price is for. */
export interface Pack {
  quantity: number;
  unit: MeasurementUnit;
  /** Worked out from a range or a shelf label, as for one loose plantain. */
  isEstimate?: true;
}

const UNITS: Record<string, { unit: MeasurementUnit; factor: number }> = {
  g: { unit: "g", factor: 1 },
  gram: { unit: "g", factor: 1 },
  kg: { unit: "kg", factor: 1 },
  ml: { unit: "ml", factor: 1 },
  l: { unit: "l", factor: 1 },
  litre: { unit: "l", factor: 1 },
  oz: { unit: "oz", factor: 1 },
  lb: { unit: "lb", factor: 1 },
};
const UNIT = "(kg|grams?|g|ml|litres?|l|oz|lbs?)(?![a-z])";
const NUMBER = "(\\d{1,5}(?:\\.\\d{1,3})?)";

const LOOSE = new RegExp(`^/?\\s*${UNIT}$`, "i");
/** "$4.41/1kg", or "6.55/kg" where a size should be. */
const SHELF_LABEL = new RegExp(`\\$?${NUMBER}\\s*/\\s*(\\d{1,4})?\\s*${UNIT}`, "i");
const RANGE = new RegExp(`(?<![\\d./])${NUMBER}\\s*-\\s*${NUMBER}\\s*${UNIT}`, "i");
const AMOUNT = new RegExp(`(?<![\\d./$])(?:(\\d{1,2})\\s*[x×]\\s*)?${NUMBER}\\s*${UNIT}`, "i");

const unitOf = (text: string) => UNITS[text.toLowerCase().replace(/s$/, "")]!;
const round = (quantity: number) => Math.round(quantity * 1000) / 1000;

/** Nothing when it isn't clear how much there is, as for "1 ea". */
export function readPack(size: string, product: string, price: number): Pack | undefined {
  const loose = LOOSE.exec(size.trim());
  if (loose) return { quantity: 1, unit: unitOf(loose[1]!).unit };
  return readAmount(size, price) ?? readAmount(product, price);
}

function readAmount(text: string, price: number): Pack | undefined {
  const range = RANGE.exec(text);
  if (range) {
    const middle = (Number(range[1]) + Number(range[2])) / 2;
    return middle > 0
      ? { quantity: round(middle), unit: unitOf(range[3]!).unit, isEstimate: true }
      : undefined;
  }
  const amount = AMOUNT.exec(text);
  if (amount) {
    const quantity = round(Number(amount[1] ?? 1) * Number(amount[2]));
    return quantity > 0 ? { quantity, unit: unitOf(amount[3]!).unit } : undefined;
  }
  const label = SHELF_LABEL.exec(text);
  if (!label || Number(label[1]) === 0) return undefined;
  const quantity = round((price / Number(label[1])) * Number(label[2] ?? 1));
  return quantity > 0 ? { quantity, unit: unitOf(label[3]!).unit, isEstimate: true } : undefined;
}
