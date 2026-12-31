import { z } from "zod";
import { name, optionalQuantity, optionalText, unit } from "./inventory";

const wantedItem = {
  name: name("what to buy", 80),
  quantity: optionalQuantity,
  unit: unit.optional(),
  note: optionalText(200),
  categoryId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((id) => id || undefined),
};

/** An amount and its unit go together. A unit on its own says nothing. */
const amountTogether = <T extends { quantity?: number; unit?: z.output<typeof unit> }>(item: T): T => ({
  ...item,
  unit: item.quantity === undefined ? undefined : (item.unit ?? "item"),
});

export const shoppingItemSchema = z.object(wantedItem).transform(amountTogether);

/** The IDs are made in the browser, so a retry after a lost answer doesn't add things twice. */
export const newShoppingItemsSchema = z
  .array(z.object({ ...wantedItem, id: z.uuid() }).transform(amountTogether))
  .min(1)
  .max(100);

export type ShoppingItemDetails = z.output<typeof shoppingItemSchema>;
export type NewShoppingItem = z.output<typeof newShoppingItemsSchema>[number];
