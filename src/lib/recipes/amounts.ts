import type { MeasurementUnit } from "@/constants/units";
import type { Database } from "@/types/database";

export type RecipeUnit = Database["public"]["Enums"]["recipe_unit"];

interface UnitFacts {
  dimension: "mass" | "volume" | "count";
  /** Grams or millilitres in one of it. Metric cups and spoons, as Canadian recipes use them. */
  size: number;
}
const UNITS: Record<RecipeUnit, UnitFacts> = {
  g: { dimension: "mass", size: 1 },
  kg: { dimension: "mass", size: 1000 },
  oz: { dimension: "mass", size: 28.349523125 },
  lb: { dimension: "mass", size: 453.59237 },
  ml: { dimension: "volume", size: 1 },
  l: { dimension: "volume", size: 1000 },
  fl_oz: { dimension: "volume", size: 29.5735295625 },
  tsp: { dimension: "volume", size: 5 },
  tbsp: { dimension: "volume", size: 15 },
  cup: { dimension: "volume", size: 250 },
  item: { dimension: "count", size: 1 },
};
export const RECIPE_UNITS = Object.keys(UNITS) as [RecipeUnit, ...RecipeUnit[]];
export const isSpoon = (unit: RecipeUnit) => unit === "tsp" || unit === "tbsp";

export interface Amount {
  quantity: number;
  unit: RecipeUnit;
}

/** The same amount in another unit, or nothing when weight, volume and items would be mixed. */
export function convert({ quantity, unit }: Amount, to: RecipeUnit): number | undefined {
  if (UNITS[unit].dimension !== UNITS[to].dimension) return undefined;
  return unit === to ? quantity : (quantity * UNITS[unit].size) / UNITS[to].size;
}

/** No food weighs more than this for each millilitre. Salt, the heaviest, is about 1.3 loose. */
const HEAVIEST_G_PER_ML = 2.2;

/**
 * Whether a weight in the kitchen covers a volume in a recipe whatever the food is. 200 g of
 * cumin is plenty for a teaspoon. When it isn't that clear, the person has to look.
 */
export function surelyCovers(stocked: Amount, needed: Amount): boolean {
  if (UNITS[stocked.unit].dimension !== "mass" || UNITS[needed.unit].dimension !== "volume") return false;
  return (
    stocked.quantity * UNITS[stocked.unit].size >=
    needed.quantity * UNITS[needed.unit].size * HEAVIEST_G_PER_ML
  );
}

export const scale = (quantity: number, by: number): number => Math.round(quantity * by * 1000) / 1000;

const SYMBOLS: Record<RecipeUnit, string> = {
  g: "g",
  kg: "kg",
  oz: "oz",
  lb: "lb",
  ml: "mL",
  l: "L",
  fl_oz: "fl oz",
  tsp: "tsp",
  tbsp: "tbsp",
  cup: "cups",
  item: "",
};
const FRACTIONS: [number, string][] = [
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.5, "½"],
  [2 / 3, "⅔"],
  [0.75, "¾"],
];

/** "1½ tsp", "250 g", "2". Weights are rounded to what a kitchen scale can show. */
export function formatAmount({ quantity, unit }: Amount, locale: string): string {
  const symbol = unit === "cup" && quantity <= 1 ? "cup" : SYMBOLS[unit];
  const number =
    UNITS[unit].size > 1 && unit !== "kg" && unit !== "l" && unit !== "lb" && unit !== "oz"
      ? withFraction(quantity, locale)
      : unit === "item"
        ? withFraction(quantity, locale)
        : new Intl.NumberFormat(locale, {
            maximumFractionDigits: quantity >= 20 ? 0 : 2,
          }).format(quantity);
  return symbol ? `${number}\u00a0${symbol}` : number;
}

function withFraction(quantity: number, locale: string): string {
  const whole = Math.floor(quantity);
  const rest = quantity - whole;
  const fraction = FRACTIONS.find(([size]) => Math.abs(size - rest) < 0.04)?.[1];
  if (fraction) return whole ? `${whole}${fraction}` : fraction;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(quantity);
}

/** What to write on a shopping list. Nobody buys a teaspoon, so spoons are left out. */
export function toShoppingAmount(amount: Amount): { quantity: number; unit: MeasurementUnit } | undefined {
  const { quantity, unit } = amount;
  if (unit === "tsp" || unit === "tbsp") return undefined;
  if (unit === "cup") return { quantity: Math.ceil(quantity * 250), unit: "ml" };
  if (unit === "item") return { quantity: Math.ceil(quantity), unit };
  if (unit === "g" || unit === "ml") return { quantity: Math.ceil(quantity), unit };
  return { quantity: Math.ceil(quantity * 100) / 100, unit };
}
