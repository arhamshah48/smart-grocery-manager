import "server-only";
import { z } from "zod";
import { isSameAmount, type MeasurementSystem, type MeasurementUnit, systemOf } from "@/constants/units";
import { openFoodFactsEnv } from "@/lib/env";
import type { CatalogueProduct, ProductLookup } from "./product-lookup";

/**
 * Open Food Facts is a free, open catalogue that anyone can edit, so anything in it can be
 * missing or wrong. It has no expiry dates and no prices that apply here, so neither is used.
 */
const TIMEOUT_MS = 5_000;
const ONE_DAY_S = 86_400;

/** Everything is optional, and a field of the wrong kind counts as missing. */
const text = z.string().trim().optional().catch(undefined);
const responseSchema = z.object({
  status: z.union([z.literal(0), z.literal(1)]).catch(0),
  product: z
    .object({
      product_name: text,
      brands: text,
      quantity: text,
      product_quantity: z.coerce.number().positive().max(100_000).optional().catch(undefined),
      product_quantity_unit: z.enum(["g", "ml"]).optional().catch(undefined),
      categories_tags: z.array(z.string()).max(200).catch([]),
    })
    .catchall(z.unknown())
    .optional()
    .catch(undefined),
});

export const openFoodFacts: ProductLookup = {
  async find(barcode, { language, measurementSystem }) {
    const { url, userAgent } = openFoodFactsEnv();
    const names = [`product_name_${language}`, "product_name"];
    const fields = [
      ...names,
      "brands",
      "quantity",
      "product_quantity",
      "product_quantity_unit",
      "categories_tags",
    ];
    const response = await fetch(`${url}/api/v2/product/${barcode}.json?fields=${fields.join(",")}`, {
      headers: { "User-Agent": userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // The answer is the same for everyone, and it asks not to be sent the same question often.
      next: { revalidate: ONE_DAY_S },
    });
    if (response.status === 404) return undefined;
    if (!response.ok) {
      throw Object.assign(new Error("Open Food Facts refused the request"), { status: response.status });
    }
    return readProduct(await response.json(), names, measurementSystem);
  },
};

export function readProduct(
  body: unknown,
  names: string[],
  system: MeasurementSystem,
): CatalogueProduct | undefined {
  const { status, product } = responseSchema.parse(body);
  if (status !== 1 || !product) return undefined;

  const brand = product.brands?.split(",")[0]?.trim().slice(0, 80) || undefined;
  const found = names.map((field) => product[field]).find((name) => typeof name === "string" && name.trim());
  if (!found) return undefined;
  return {
    name: withoutBrand(String(found).replace(/\s+/g, " ").trim(), brand).slice(0, 80).trim(),
    brand,
    pack:
      readPack(product.quantity, system) ??
      (product.product_quantity && product.product_quantity_unit
        ? { quantity: product.product_quantity, unit: product.product_quantity_unit }
        : undefined),
    categoryKey: findCategory(product.categories_tags),
  };
}

/** "Natrel 2% milk" is "2% milk", because the brand has its own field. */
function withoutBrand(name: string, brand: string | undefined): string {
  if (!brand || !name.toLowerCase().startsWith(`${brand.toLowerCase()} `)) return name;
  const rest = name.slice(brand.length).trim();
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

const PACK_UNITS: Record<string, { unit: MeasurementUnit; factor: number }> = {
  g: { unit: "g", factor: 1 },
  kg: { unit: "kg", factor: 1 },
  ml: { unit: "ml", factor: 1 },
  cl: { unit: "ml", factor: 10 },
  l: { unit: "l", factor: 1 },
  oz: { unit: "oz", factor: 1 },
  lb: { unit: "lb", factor: 1 },
  "fl oz": { unit: "fl_oz", factor: 1 },
};

const AMOUNT =
  /(?:(\d{1,3})\s*[x×*]\s*)?(\d{1,5}(?:[.,]\d{1,3})?)\s*(fl\.?\s?oz|kg|g|ml|cl|l|oz|lb)s?(?![a-z])/gi;

/**
 * Reads what people type: "2 L", "1,89 L", "6 x 355 ml", "400g". A package often says the same
 * thing twice, as in "35.3 oz (1 kg)", and then the household's own units are the better choice.
 */
export function readPack(quantity: string | undefined, system: MeasurementSystem): CatalogueProduct["pack"] {
  const printed = quantity?.trim() ?? "";
  const matches = [...printed.matchAll(AMOUNT)];
  // "12 cans of 355 ml" would come out as one can.
  if (matches[0]?.index !== 0) return undefined;

  const [first, ...others] = matches.flatMap(([, count, amount, unit]) => {
    const { unit: known, factor } = PACK_UNITS[unit!.toLowerCase().replace(/^fl.*/, "fl oz")]!;
    const total = Number(count ?? 1) * Number(amount!.replace(",", ".")) * factor;
    return total > 0 ? { quantity: Math.round(total * 1000) / 1000, unit: known } : [];
  });
  if (!first || systemOf(first.unit) === system) return first;
  return others.find((other) => systemOf(other.unit) === system && isSameAmount(first, other)) ?? first;
}

/** How something is kept says more about where it belongs than what it is. */
const KEPT: Record<string, string> = {
  "en:frozen-foods": "frozen",
  "en:canned-foods": "canned",
};
/** Otherwise its categories run from general to specific, so the last one known here fits best. */
const CATEGORIES: Record<string, string> = {
  "en:fruits": "fruits",
  "en:fresh-fruits": "fruits",
  "en:vegetables": "vegetables",
  "en:fresh-vegetables": "vegetables",
  "en:dairies": "dairy",
  "en:milks": "dairy",
  "en:eggs": "dairy",
  "en:meats": "meat_seafood",
  "en:meats-and-their-products": "meat_seafood",
  "en:seafood": "meat_seafood",
  "en:cereals-and-potatoes": "grains",
  "en:cereals-and-their-products": "grains",
  "en:pastas": "grains",
  "en:rices": "grains",
  "en:breakfast-cereals": "grains",
  "en:breads": "bakery",
  "en:beverages": "beverages",
  "en:snacks": "snacks",
  "en:salty-snacks": "snacks",
  "en:crisps": "snacks",
  "en:nuts": "snacks",
  "en:dried-fruits": "snacks",
  "en:spices": "spices",
  "en:condiments": "spices",
  "en:sauces": "spices",
  "en:vegetable-oils": "spices",
  "en:fruit-and-fruit-seed-oils": "spices",
  "en:sweet-spreads": "spices",
  "en:nut-butters": "spices",
  "en:syrups": "spices",
  "en:soups": "canned",
};
function findCategory(tags: string[]): string | undefined {
  const known = (list: Record<string, string>) =>
    tags.flatMap((tag) => (Object.hasOwn(list, tag) ? list[tag]! : [])).at(-1);
  return known(KEPT) ?? known(CATEGORIES);
}
