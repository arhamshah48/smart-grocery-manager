import { z } from "zod";
import { name, optionalDate, optionalPrice, optionalText, quantity, unit } from "./inventory";

/** Room to spare below the 4.5 MB that Vercel accepts in one request. */
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;

export const PAYMENT_METHODS = {
  debit: "Debit",
  credit: "Credit",
  cash: "Cash",
  gift_card: "Gift card",
  other: "Something else",
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

const typed = z.union([z.string(), z.number()]).optional();
const itemId = z.uuid().optional();
const lineName = name("what it is", 80);
const optionalCategory = z
  .union([z.uuid(), z.literal("")])
  .optional()
  .transform((id) => id || undefined);

/**
 * What each line asks for depends on what is done with it. The first part lists every field, so
 * the form can hold them all. The second checks only the ones that matter.
 */
const lineSchema = z
  .object({
    itemId,
    action: z.string(),
    name: z.string(),
    quantity: typed,
    unit: z.string().optional(),
    lineTotal: typed,
    locationId: z.string().optional(),
    categoryId: z.string().optional(),
    dateType: z.string().optional(),
    useByDate: z.string().optional(),
  })
  .pipe(
    z.discriminatedUnion(
      "action",
      [
        z.object({
          action: z.literal("add"),
          itemId,
          name: lineName,
          quantity,
          unit,
          lineTotal: optionalPrice,
          locationId: z.uuid("Choose a place."),
          categoryId: z.uuid("Choose a category."),
          dateType: z.enum(["best_before", "expiry"]),
          useByDate: optionalDate,
        }),
        z.object({
          action: z.literal("keep"),
          itemId,
          name: lineName,
          lineTotal: optionalPrice,
          categoryId: optionalCategory,
        }),
        z.object({ action: z.literal("ignore"), itemId, name: z.string() }),
      ],
      { error: "Choose what to do with this line." },
    ),
  );

const taxes = z
  .array(
    z
      .object({ label: z.string().trim().max(20, "Use 20 characters or fewer."), amount: optionalPrice })
      .refine(({ label, amount }) => label || !amount, { path: ["label"], message: "Enter which tax." }),
  )
  .max(6)
  // A tax nobody paid isn't worth keeping.
  .transform((all) => all.flatMap(({ label, amount }) => (amount ? [{ label, amount }] : [])));

/** Every way of saving a purchase has the same fields, so they share the same parts of a form. */
const purchaseFields = {
  storeName: optionalText(80),
  purchasedOn: optionalDate.pipe(z.string("Enter the day.")),
  paymentMethod: z
    .enum(["", ...(Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]])])
    .optional()
    .transform((method) => method || undefined),
  taxes,
  discountTotal: optionalPrice.transform((amount) => amount ?? 0),
  lines: z.array(lineSchema).max(200),
};
const total = optionalPrice.pipe(z.number("Enter the total."));

export const receiptReviewSchema = z.object({
  ...purchaseFields,
  total,
  lines: purchaseFields.lines.min(1, "Add at least one line."),
});

/** Typed in by hand. Every line is one that only keeps the price. */
export const purchaseSchema = z.object({ ...purchaseFields, total });

/** Putting a shopping list away. Without a total, only the groceries are saved. */
export const putAwaySchema = z.object({ ...purchaseFields, total: optionalPrice }).refine(
  // Otherwise these would be thrown away without a word.
  ({ total: paid, storeName, paymentMethod, taxes: taxed, discountTotal }) =>
    paid !== undefined || !(storeName || paymentMethod || taxed.length > 0 || discountTotal),
  { path: ["total"], message: "Enter the total too, or clear the rest of what you paid." },
);

export const budgetSchema = z.object({
  amount: optionalPrice.pipe(
    z.number("Enter an amount.").positive("Enter an amount above zero, or remove the budget."),
  ),
});

/** "2026-12" in the address. Anything unreadable means the current month. */
export const monthSchema = z
  .string()
  .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
  .transform((month) => `${month}-01`)
  .optional()
  .catch(undefined);

export type PurchaseInput = z.input<typeof purchaseSchema>;
export type PurchaseDetails = z.output<typeof purchaseSchema>;
export type PutAwayDetails = z.output<typeof putAwaySchema>;
