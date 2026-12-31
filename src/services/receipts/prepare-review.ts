import "server-only";
import type { MeasurementUnit } from "@/constants/units";
import { LoadError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { findSameProduct } from "@/lib/utilities/match-products";
import { type AddedByHand, wasAddedByHand } from "@/lib/utilities/receipt-review";
import { suggestAmount } from "@/lib/utilities/suggest-amount";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import type { Receipt } from "./receipt-service";

/** A line of a receipt with the form's starting values. */
export interface SuggestedLine {
  itemId: string;
  rawText: string;
  isUncertain: boolean;
  /** Empty when someone has to choose. Nothing doubtful is decided for them. */
  action: "add" | "keep" | "";
  name: string;
  quantity: number | "";
  unit: MeasurementUnit;
  /** The receipt doesn't say how much, so the amount is the same as last time. */
  isGuess?: true;
  lineTotal: number | "";
  /** Empty unless the household has kept this product somewhere before. */
  locationId: string;
  categoryId: string;
}

export interface ReadLine {
  id: string;
  rawText: string;
  name: string;
  quantity: number;
  unit: MeasurementUnit;
  lineTotal: number | null;
  isUncertain: boolean;
  isCharge: boolean;
}

interface ReviewHelp {
  products: KnownProduct[];
  /** What the same words turned out to be last time. Null means it isn't kept in the inventory. */
  remembered: Map<string, string | null>;
  addedByHand: AddedByHand[];
  purchasedOn: string | null;
  otherCategoryId: string;
}

export function suggestLine(line: ReadLine, help: ReviewHelp): SuggestedLine {
  const isRemembered = help.remembered.has(line.name);
  const rememberedId = help.remembered.get(line.name);
  const product =
    rememberedId === null
      ? undefined
      : (help.products.find(({ id }) => id === rememberedId) ?? findSameProduct(line.name, help.products));

  const isKept = line.isCharge || (isRemembered && rememberedId === null);
  const needsChoice = line.isUncertain || wasAddedByHand(product?.id, help.purchasedOn, help.addedByHand);
  return {
    itemId: line.id,
    rawText: line.rawText,
    isUncertain: line.isUncertain,
    action: needsChoice ? "" : isKept ? "keep" : "add",
    name: product?.name ?? line.name,
    ...suggestAmount(line, product),
    lineTotal: line.lineTotal ?? "",
    locationId: product?.locationId ?? "",
    categoryId: product?.categoryId ?? help.otherCategoryId,
  };
}

export async function prepareReview(
  householdId: string,
  receipt: Receipt,
  { products, otherCategoryId }: { products: KnownProduct[]; otherCategoryId: string },
): Promise<{ lines: SuggestedLine[]; addedByHand: AddedByHand[] }> {
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("receipt_items")
    .select("*")
    .eq("household_id", householdId)
    .eq("receipt_id", receipt.id)
    .order("position");
  if (error) throw new LoadError("receipt lines", error);

  const [earlier, byHand] = await Promise.all([
    supabase
      .from("receipt_items")
      .select("name, product_id")
      .eq("household_id", householdId)
      .eq("decision", "accepted")
      .in("name", [...new Set(rows.map(({ name }) => name))])
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("inventory_batches")
      .select("product_id, purchased_on")
      .eq("household_id", householdId)
      .is("purchase_item_id", null)
      .gt("quantity", 0)
      .not("purchased_on", "is", null)
      .order("purchased_on", { ascending: false })
      .limit(500),
  ]);
  if (earlier.error) throw new LoadError("earlier receipt lines", earlier.error);
  if (byHand.error) throw new LoadError("recent groceries", byHand.error);

  const remembered = new Map<string, string | null>();
  for (const { name, product_id } of earlier.data) {
    if (!remembered.has(name)) remembered.set(name, product_id);
  }
  const addedByHand = byHand.data.map(({ product_id, purchased_on }) => ({
    productId: product_id,
    purchasedOn: purchased_on!,
  }));
  const help = { products, remembered, addedByHand, purchasedOn: receipt.purchasedOn, otherCategoryId };
  return {
    lines: rows.map((row) =>
      suggestLine(
        {
          id: row.id,
          rawText: row.raw_text,
          name: row.name,
          quantity: row.quantity,
          unit: row.unit,
          lineTotal: row.line_total,
          isUncertain: row.is_uncertain,
          isCharge: row.is_charge,
        },
        help,
      ),
    ),
    addedByHand,
  };
}
