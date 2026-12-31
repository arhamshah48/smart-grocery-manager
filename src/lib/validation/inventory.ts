import { z } from "zod";
import { MEASUREMENT_UNITS } from "@/constants/units";
import { BARCODE_PROBLEMS, parseBarcode } from "@/lib/utilities/barcode";

/**
 * Forms hold what was typed. These turn it into what the database takes, and accept their own
 * output too, because the browser checks a form first and the server checks it again.
 */
const typed = z.union([z.string(), z.number()]).optional();

/** "1,5" is accepted, because some phone keyboards have no point. "1,500" could mean two things. */
function readDecimal(value: string | number | undefined): string {
  const text = String(value ?? "").trim();
  return /^\d+,\d{1,2}$/.test(text) ? text.replace(",", ".") : text;
}

function decimal({ decimals, example }: { decimals: number; example: string }) {
  const pattern = new RegExp(`^\\d{1,8}(\\.\\d{1,${decimals}})?$`);
  return typed.transform(readDecimal).refine((text) => text === "" || pattern.test(text), {
    message: `Enter a number, like ${example}.`,
    abort: true,
  });
}

const amount = decimal({ decimals: 3, example: "1.5" });
export const quantity = amount
  .refine((text) => text !== "", { message: "Enter an amount.", abort: true })
  .transform(Number)
  .refine((value) => value > 0, "Enter an amount above zero.");
export const optionalQuantity = amount
  .transform((text) => (text === "" ? undefined : Number(text)))
  .refine((value) => value === undefined || value > 0, "Enter an amount above zero, or leave it empty.");
export const optionalPrice = decimal({ decimals: 2, example: "4.99" }).transform((text) =>
  text === "" ? undefined : Number(text),
);

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .optional()
    .transform((text) => text || undefined);

export const optionalDate = z
  .string()
  .optional()
  .transform((text) => text || undefined)
  .refine((text) => !text || (z.iso.date().safeParse(text).success && text >= "2000" && text < "2200"), {
    message: "Enter a full date.",
  });

export const unit = z.enum(MEASUREMENT_UNITS);
export const name = (what: string, max: number) =>
  z.string().trim().min(1, `Enter ${what}.`).max(max, `Use ${max} characters or fewer.`);

export const requestSchema = z.object({ id: z.uuid(), requestId: z.uuid() });

export const amountSchema = z.object({ quantity, unit });

export const DISCARD_REASONS = {
  past_date: "Past its date",
  spoiled: "It spoiled",
  unwanted: "Nobody wanted it",
  other: "Something else",
} as const;
export type DiscardReason = keyof typeof DISCARD_REASONS;

export const discardSchema = amountSchema.extend({
  reason: z.enum(Object.keys(DISCARD_REASONS) as [DiscardReason, ...DiscardReason[]]),
});
export const moveSchema = amountSchema.extend({ locationId: z.uuid("Choose a place.") });

export const batchDetailsSchema = z.object({
  /** Which kind of date the package shows. Ignored while there is no date. */
  dateType: z.enum(["best_before", "expiry"]),
  useByDate: optionalDate,
  purchasedOn: optionalDate,
  brand: optionalText(80),
  price: optionalPrice,
  notes: optionalText(500),
});

const barcode = z.string().transform((text, context) => {
  const parsed = parseBarcode(text);
  if (parsed.ok) return parsed.barcode;
  context.addIssue({ code: "custom", message: BARCODE_PROBLEMS[parsed.problem] });
  return z.NEVER;
});

export const barcodeLookupSchema = z.object({ barcode });

export const addGroceriesSchema = batchDetailsSchema.extend({
  productName: name("what it is", 80),
  quantity,
  unit,
  locationId: z.uuid("Choose a place."),
  categoryId: z.uuid("Choose a category."),
  /** Set after scanning. Then the amount is what one package holds. */
  barcode: barcode.optional(),
  barcodeSource: z.enum(["manual", "open_food_facts"]).optional(),
  packs: z.coerce
    .number<number | string | undefined>("Enter how many.")
    .int("Use whole packages.")
    .min(1, "Enter at least 1.")
    .max(99, "Enter 99 or fewer.")
    .optional(),
});

export const productSchema = z.object({
  name: name("a name", 80),
  categoryId: z.uuid("Choose a category."),
  defaultUnit: unit,
  lowStockQuantity: optionalQuantity,
});

export const listNameSchema = z.object({ name: name("a name", 40) });

const days = (label: string) =>
  z.coerce.number<number | string>(label).int("Use whole days.").min(1, "Use at least 1 day.");
export const dateWarningsSchema = z
  .object({ urgentDays: days("Enter a number of days."), soonDays: days("Enter a number of days.") })
  .refine(({ soonDays }) => soonDays <= 60, { path: ["soonDays"], message: "Use 60 days or fewer." })
  .refine(({ urgentDays, soonDays }) => urgentDays < soonDays, {
    path: ["soonDays"],
    message: "This has to be more days than urgent.",
  });

export type Amount = z.output<typeof amountSchema>;
export type BatchDetails = z.output<typeof batchDetailsSchema>;
export type NewGroceries = z.output<typeof addGroceriesSchema>;
export type ProductDetails = z.output<typeof productSchema>;
export type DateWarnings = z.output<typeof dateWarningsSchema>;

/** What the address of the inventory page asks for. Anything unreadable falls back to showing everything. */
export const inventoryFiltersSchema = z.object({
  q: z.string().trim().max(80).catch(""),
  category: z.uuid().optional().catch(undefined),
  place: z.uuid().optional().catch(undefined),
  show: z.enum(["all", "soon", "past", "low", "out"]).catch("all"),
  sort: z.enum(["date", "name", "recent"]).catch("date"),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type InventoryFilters = z.output<typeof inventoryFiltersSchema>;
