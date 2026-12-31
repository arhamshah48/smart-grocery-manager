import "server-only";
import type { MeasurementUnit } from "@/constants/units";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { canManageHousehold } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { addDays, addMonths, todayIn } from "@/lib/utilities/calendar";
import type { PaymentMethod, PurchaseDetails } from "@/lib/validation/purchases";
import type { Household } from "@/services/households/household-service";
import { deleteReceipt } from "@/services/receipts/receipt-service";
import type { Database } from "@/types/database";

export interface TaxLine {
  label: string;
  amount: number;
}

export interface PurchaseItem {
  id: string;
  description: string;
  productId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  quantity: number | null;
  unit: MeasurementUnit | null;
  lineTotal: number | null;
}

/** What someone in the household paid for. Groceries on a shelf are separate from this. */
export interface Purchase {
  id: string;
  source: Database["public"]["Enums"]["purchase_source"];
  /** The receipt it came from, while that is still there. */
  receiptId: string | null;
  storeName: string | null;
  purchasedOn: string;
  discountTotal: number;
  taxes: TaxLine[];
  total: number;
  currencyCode: string;
  paymentMethod: PaymentMethod | null;
  recordedBy: { id: string; name: string } | null;
  items: PurchaseItem[];
}

export type PurchaseEntry = Pick<Purchase, "id" | "storeName" | "purchasedOn" | "total" | "currencyCode"> & {
  itemCount: number;
};

export async function findPurchase(householdId: string, purchaseId: string): Promise<Purchase | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select(
      `*,
      recorded_by:profiles (id, display_name),
      receipts (id),
      purchase_items (
        *,
        category:product_categories (id, name),
        product:products (category:product_categories (id, name))
      )`,
    )
    .eq("household_id", householdId)
    .eq("id", purchaseId)
    .order("position", { referencedTable: "purchase_items" })
    .maybeSingle();
  if (error) throw new LoadError("purchase", error);
  if (!data) return undefined;
  return {
    id: data.id,
    source: data.source,
    receiptId: data.receipts?.id ?? null,
    storeName: data.store_name,
    purchasedOn: data.purchased_on,
    discountTotal: data.discount_total,
    // The database only accepts this shape.
    taxes: data.taxes as unknown as TaxLine[],
    total: data.total,
    currencyCode: data.currency_code,
    paymentMethod: data.payment_method,
    recordedBy: data.recorded_by && { id: data.recorded_by.id, name: data.recorded_by.display_name },
    items: data.purchase_items.map((item) => {
      const category = item.product?.category ?? item.category;
      return {
        id: item.id,
        description: item.description,
        productId: item.product_id,
        categoryId: category?.id ?? null,
        categoryName: category?.name ?? null,
        quantity: item.quantity,
        unit: item.unit,
        lineTotal: item.line_total,
      };
    }),
  };
}

/** One month, the latest first. */
export async function listPurchases(
  householdId: string,
  { month, limit }: { month: string; limit: number },
): Promise<PurchaseEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("id, store_name, purchased_on, total, currency_code, purchase_items (count)")
    .eq("household_id", householdId)
    .gte("purchased_on", month)
    .lt("purchased_on", addMonths(month, 1))
    .order("purchased_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new LoadError("purchases", error);
  return data.map((row) => ({
    id: row.id,
    storeName: row.store_name,
    purchasedOn: row.purchased_on,
    total: row.total,
    currencyCode: row.currency_code,
    itemCount: row.purchase_items[0]?.count ?? 0,
  }));
}

/** Another photo of the same receipt is a different file, but it says the same thing. */
export async function hasPurchaseLike(
  householdId: string,
  { purchasedOn, total }: { purchasedOn: string | null; total: number | null },
): Promise<boolean> {
  if (!purchasedOn || total === null) return false;
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("purchases")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .eq("purchased_on", purchasedOn)
    .eq("total", total);
  if (error) throw new LoadError("purchases", error);
  return (count ?? 0) > 0;
}

/** Something saved for today or yesterday, which may be what is in the bags now. */
export async function findRecentPurchase(
  householdId: string,
  today: string,
): Promise<Pick<Purchase, "id" | "storeName" | "purchasedOn"> | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("id, store_name, purchased_on")
    .eq("household_id", householdId)
    .gte("purchased_on", addDays(today, -1))
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new LoadError("purchases", error);
  return data ? { id: data.id, storeName: data.store_name, purchasedOn: data.purchased_on } : undefined;
}

/** Where this household shops, the most recent first, so a store keeps one spelling. */
export async function listStoreNames(householdId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("store_name")
    .eq("household_id", householdId)
    .not("store_name", "is", null)
    .order("purchased_on", { ascending: false })
    .limit(200);
  if (error) throw new LoadError("stores", error);
  const names = new Map<string, string>();
  for (const { store_name } of data) {
    if (store_name && !names.has(store_name.toLowerCase())) names.set(store_name.toLowerCase(), store_name);
  }
  return [...names.values()];
}

function purchaseArguments({
  storeName,
  purchasedOn,
  discountTotal,
  taxes,
  total,
  paymentMethod,
  lines,
}: PurchaseDetails) {
  return {
    p_store_name: storeName,
    p_purchased_on: purchasedOn,
    p_discount_total: discountTotal,
    p_taxes: taxes.map(({ label, amount }) => ({ label, amount })),
    p_total: total,
    p_payment_method: paymentMethod,
    p_items: lines.flatMap((line) =>
      line.action === "ignore"
        ? []
        : [
            {
              id: line.itemId ?? null,
              name: line.name,
              category_id: line.categoryId ?? null,
              line_total: line.lineTotal ?? null,
            },
          ],
    ),
  };
}

const NOT_YET = { purchasedOn: "That day hasn't come yet." };

/** `requestId` stays the same when a request is repeated, so the purchase is only saved once. */
export async function recordPurchase(
  household: Pick<Household, "timezone">,
  { id: householdId, requestId }: { id: string; requestId: string },
  purchase: PurchaseDetails,
  { allowDuplicate }: { allowDuplicate: boolean },
): Promise<ActionResult<{ purchaseId: string }>> {
  if (purchase.purchasedOn > todayIn(household.timezone)) return failure("invalid", NOT_YET);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_purchase", {
    p_household_id: householdId,
    p_request_id: requestId,
    ...purchaseArguments(purchase),
    p_allow_duplicate: allowDuplicate,
  });
  return error ? failureFrom("purchases.record", error) : success({ purchaseId: data });
}

export async function updatePurchase(
  household: Pick<Household, "timezone">,
  purchaseId: string,
  purchase: PurchaseDetails,
): Promise<ActionResult> {
  if (purchase.purchasedOn > todayIn(household.timezone)) return failure("invalid", NOT_YET);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_purchase", {
    p_purchase_id: purchaseId,
    ...purchaseArguments(purchase),
  });
  return error ? failureFrom("purchases.update", error) : success();
}

/** Whoever recorded it, and administrators. The database checks this too. */
export const canDeletePurchase = (
  { recordedBy }: Pick<Purchase, "recordedBy">,
  { userId, role }: { userId: string; role: Household["role"] },
) => recordedBy?.id === userId || canManageHousehold(role);

/** Its receipt goes with it. The groceries stay. */
export async function deletePurchase(
  household: Pick<Household, "id" | "role">,
  userId: string,
  purchaseId: string,
): Promise<ActionResult> {
  const purchase = await findPurchase(household.id, purchaseId);
  if (!purchase) return failure("not_found");
  // A photo can't be brought back, so this comes before touching it.
  if (!canDeletePurchase(purchase, { userId, role: household.role })) return failure("forbidden");
  if (purchase.receiptId) {
    const receipt = await deleteReceipt(household.id, purchase.receiptId);
    if (!receipt.ok) return receipt;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_purchase", { p_purchase_id: purchaseId });
  return error ? failureFrom("purchases.delete", error) : success();
}
