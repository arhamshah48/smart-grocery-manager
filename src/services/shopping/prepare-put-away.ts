import "server-only";
import { LoadError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { type AddedAlready, type SuggestedLine, wasAddedAlready } from "@/lib/utilities/purchase-review";
import { suggestAmount } from "@/lib/utilities/suggest-amount";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import type { ShoppingItem } from "./shopping-service";

interface PutAwayHelp {
  products: KnownProduct[];
  /** Names that were bought before without going into the inventory, in lower case. */
  notTracked: Set<string>;
  addedAlready: AddedAlready[];
  today: string;
}

/** Like the lines of a receipt: what is known is filled in, and what isn't is left for someone to say. */
export function suggestPutAwayLine(item: ShoppingItem, help: PutAwayHelp): SuggestedLine {
  const product = help.products.find(({ id }) => id === item.productId);
  const isTracked = product || !help.notTracked.has(item.name.toLowerCase());
  return {
    itemId: item.id,
    action: wasAddedAlready(product?.id, help.today, help.addedAlready) ? "" : isTracked ? "add" : "keep",
    name: item.name,
    ...amountOf(item, product),
    lineTotal: "",
    locationId: product?.locationId ?? "",
    categoryId: item.categoryId,
  };
}

function amountOf({ quantity, unit }: ShoppingItem, product: KnownProduct | undefined) {
  if (quantity !== null && unit !== null) return suggestAmount({ quantity, unit }, product);
  // Nobody wrote down how much. The same as last time is likely, but it is still a guess.
  if (product?.lastAmount) return { ...product.lastAmount, isGuess: true as const };
  return suggestAmount({ quantity: 1, unit: "item" }, product);
}

export async function preparePutAway(
  householdId: string,
  items: ShoppingItem[],
  help: Omit<PutAwayHelp, "notTracked">,
): Promise<SuggestedLine[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shopping_items")
    .select("name")
    .eq("household_id", householdId)
    .is("product_id", null)
    .not("finished_at", "is", null)
    .order("finished_at", { ascending: false })
    .limit(1000);
  if (error) throw new LoadError("earlier shopping", error);
  const notTracked = new Set(data.map(({ name }) => name.toLowerCase()));
  return items.map((item) => suggestPutAwayLine(item, { ...help, notTracked }));
}
