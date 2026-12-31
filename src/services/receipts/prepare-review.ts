import "server-only";
import type { MeasurementUnit } from "@/constants/units";
import { LoadError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { findSameProduct } from "@/lib/utilities/match-products";
import { type AddedAlready, type SuggestedLine, wasAddedAlready } from "@/lib/utilities/purchase-review";
import { suggestAmount } from "@/lib/utilities/suggest-amount";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import type { Receipt } from "./receipt-service";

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
  /** The category that the same words were given last time, for things that aren't kept. */
  rememberedCategories: Map<string, string>;
  addedAlready: AddedAlready[];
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
  const needsChoice = line.isUncertain || wasAddedAlready(product?.id, help.purchasedOn, help.addedAlready);
  return {
    itemId: line.id,
    rawText: line.rawText,
    isUncertain: line.isUncertain,
    action: needsChoice ? "" : isKept ? "keep" : "add",
    name: product?.name ?? line.name,
    ...suggestAmount(line, product),
    lineTotal: line.lineTotal ?? "",
    locationId: product?.locationId ?? "",
    categoryId:
      product?.categoryId ??
      help.rememberedCategories.get(line.name) ??
      // A deposit or a bag has no category until someone gives it one.
      (line.isCharge ? "" : help.otherCategoryId),
  };
}

export async function prepareReview(
  householdId: string,
  receipt: Receipt,
  help: Pick<ReviewHelp, "products" | "addedAlready" | "otherCategoryId">,
): Promise<SuggestedLine[]> {
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("receipt_items")
    .select("*")
    .eq("household_id", householdId)
    .eq("receipt_id", receipt.id)
    .order("position");
  if (error) throw new LoadError("receipt lines", error);

  const names = [...new Set(rows.map(({ name }) => name))];
  const [earlier, sorted] = await Promise.all([
    supabase
      .from("receipt_items")
      .select("name, product_id")
      .eq("household_id", householdId)
      .eq("decision", "accepted")
      .in("name", names)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("purchase_items")
      .select("description, category_id, purchases!inner (created_at)")
      .eq("household_id", householdId)
      .not("category_id", "is", null)
      .in("description", names)
      .order("created_at", { referencedTable: "purchases", ascending: false })
      .limit(1000),
  ]);
  if (earlier.error) throw new LoadError("earlier receipt lines", earlier.error);
  if (sorted.error) throw new LoadError("earlier purchases", sorted.error);

  const remembered = new Map<string, string | null>();
  for (const { name, product_id } of earlier.data) {
    if (!remembered.has(name)) remembered.set(name, product_id);
  }
  const rememberedCategories = new Map<string, string>();
  for (const { description, category_id } of sorted.data) {
    if (category_id && !rememberedCategories.has(description)) {
      rememberedCategories.set(description, category_id);
    }
  }
  return rows.map((row) =>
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
      { ...help, remembered, rememberedCategories, purchasedOn: receipt.purchasedOn },
    ),
  );
}
