import { z } from "zod";
import { name, optionalDate, optionalPrice, optionalText, quantity, unit } from "./inventory";

/** Room to spare below the 4.5 MB that Vercel accepts in one request. */
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;

const typed = z.union([z.string(), z.number()]).optional();
const itemId = z.uuid().optional();
const lineName = name("what it is", 80);

/**
 * What each line asks for depends on what is done with it. The first part lists every field, so
 * the form can hold them all. The second checks only the ones that matter.
 */
const reviewLineSchema = z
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
        z.object({ action: z.literal("keep"), itemId, name: lineName, lineTotal: optionalPrice }),
        z.object({ action: z.literal("ignore"), itemId, name: z.string() }),
      ],
      { error: "Choose what to do with this line." },
    ),
  );

export const receiptReviewSchema = z.object({
  storeName: optionalText(80),
  purchasedOn: optionalDate.pipe(z.string("Enter the date on the receipt.")),
  taxes: z
    .array(
      z
        .object({ label: z.string().trim().max(20, "Use 20 characters or fewer."), amount: optionalPrice })
        .refine(({ label, amount }) => label || !amount, { path: ["label"], message: "Enter which tax." }),
    )
    .max(6)
    // A tax nobody paid isn't worth keeping.
    .transform((taxes) => taxes.flatMap(({ label, amount }) => (amount ? [{ label, amount }] : []))),
  discountTotal: optionalPrice.transform((amount) => amount ?? 0),
  total: optionalPrice.pipe(z.number("Enter the total.")),
  lines: z.array(reviewLineSchema).min(1, "Add at least one line.").max(200),
});

export type ReceiptReviewInput = z.input<typeof receiptReviewSchema>;
export type ReceiptReview = z.output<typeof receiptReviewSchema>;
