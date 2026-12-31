import type { Database } from "@/types/database";

export type MeasurementUnit = Database["public"]["Enums"]["measurement_unit"];
export type MeasurementSystem = "metric" | "imperial";

/**
 * Amounts only convert within a dimension, and only the database converts them. The same
 * groups are in `private.unit_dimension`.
 */
const UNITS: Record<
  MeasurementUnit,
  { symbol: string; name: string; dimension: "mass" | "volume" | "count" }
> = {
  g: { symbol: "g", name: "grams (g)", dimension: "mass" },
  kg: { symbol: "kg", name: "kilograms (kg)", dimension: "mass" },
  oz: { symbol: "oz", name: "ounces (oz)", dimension: "mass" },
  lb: { symbol: "lb", name: "pounds (lb)", dimension: "mass" },
  ml: { symbol: "mL", name: "millilitres (mL)", dimension: "volume" },
  l: { symbol: "L", name: "litres (L)", dimension: "volume" },
  fl_oz: { symbol: "fl oz", name: "fluid ounces (fl oz)", dimension: "volume" },
  item: { symbol: "items", name: "items", dimension: "count" },
};

export const MEASUREMENT_UNITS = Object.keys(UNITS) as [MeasurementUnit, ...MeasurementUnit[]];

const ORDER: Record<MeasurementSystem, MeasurementUnit[]> = {
  metric: ["item", "g", "kg", "ml", "l", "oz", "lb", "fl_oz"],
  imperial: ["item", "oz", "lb", "fl_oz", "g", "kg", "ml", "l"],
};

/** Every unit, the household's own system first. `like` keeps only those that convert to it. */
export function unitOptions(system: MeasurementSystem, like?: MeasurementUnit) {
  return ORDER[system]
    .filter((unit) => !like || UNITS[unit].dimension === UNITS[like].dimension)
    .map((unit) => ({ value: unit, label: UNITS[unit].name }));
}

/** "0.5 L", "12 items". Up to three decimals, which is what the database keeps. */
export function formatQuantity(quantity: number, unit: MeasurementUnit, locale: string): string {
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(quantity);
  if (unit === "item") return `${amount}\u00a0${quantity === 1 ? "item" : "items"}`;
  return `${amount}\u00a0${UNITS[unit].symbol}`;
}

/** Three packages of 0.355 L. Works in thousandths, because that is what the database keeps. */
export function multiplyQuantity(quantity: number, times: number): number {
  return (Math.round(quantity * 1000) * times) / 1000;
}

/** Whether an amount in one unit can be written in the other. */
export function areUnitsAlike(a: MeasurementUnit, b: MeasurementUnit): boolean {
  return UNITS[a].dimension === UNITS[b].dimension;
}

const IMPERIAL: Partial<Record<MeasurementUnit, { unit: MeasurementUnit; size: number }>> = {
  oz: { unit: "g", size: 28.35 },
  lb: { unit: "g", size: 453.6 },
  fl_oz: { unit: "ml", size: 29.57 },
};

/** Things that are counted belong to neither. */
export function systemOf(unit: MeasurementUnit): MeasurementSystem | undefined {
  if (unit === "item") return undefined;
  return unit in IMPERIAL ? "imperial" : "metric";
}

interface Amount {
  quantity: number;
  unit: MeasurementUnit;
}

/** Whether a package means the same by both, give or take rounding: "35.3 oz (1 kg)". */
export function isSameAmount(a: Amount, b: Amount): boolean {
  if (!areUnitsAlike(a.unit, b.unit)) return false;
  const roughly = ({ quantity, unit }: Amount) =>
    quantity * (IMPERIAL[unit]?.size ?? (unit === "kg" || unit === "l" ? 1000 : 1));
  return Math.abs(roughly(a) / roughly(b) - 1) < 0.05;
}
