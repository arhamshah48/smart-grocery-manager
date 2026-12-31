import "server-only";
import type { MeasurementUnit } from "@/constants/units";
import { LoadError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { AddedAlready } from "@/lib/utilities/purchase-review";
import type { InventoryFilters } from "@/lib/validation/inventory";
import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type Freshness = Enums["freshness"];

/** One purchase of one product, with some of it left. */
export interface InventoryItem {
  id: string;
  productId: string;
  productName: string;
  locationId: string;
  locationName: string;
  quantity: number;
  unit: MeasurementUnit;
  dateType: Enums["batch_date_type"];
  useByDate: string | null;
  daysLeft: number | null;
  freshness: Freshness;
  purchasedOn: string | null;
  brand: string | null;
  price: number | null;
  currencyCode: string | null;
  notes: string | null;
}

/** A product and everything left of it, added up in its own unit. */
export interface ProductStock {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  defaultUnit: MeasurementUnit;
  lowStockQuantity: number | null;
  quantity: number;
  batchCount: number;
  isLow: boolean;
}

export interface Movement {
  id: string;
  kind: Enums["inventory_movement_kind"];
  quantityChange: number;
  quantityAfter: number;
  unit: MeasurementUnit;
  toLocationName: string | null;
  reason: string | null;
  isUndo: boolean;
  actorName: string;
  createdAt: string;
}

export const INVENTORY_PAGE_SIZE = 200;
const NEEDS_USING: Freshness[] = ["expired", "past_best_before", "today", "urgent", "soon"];
const PAST: Freshness[] = ["expired", "past_best_before"];

function toItem(row: Database["public"]["Views"]["inventory_items"]["Row"]): InventoryItem {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    locationId: row.location_id,
    locationName: row.location_name,
    quantity: row.quantity,
    unit: row.unit,
    dateType: row.date_type,
    useByDate: row.use_by_date,
    daysLeft: row.days_left,
    freshness: row.freshness ?? "undated",
    purchasedOn: row.purchased_on,
    brand: row.brand,
    price: row.price,
    currencyCode: row.currency_code,
    notes: row.notes,
  };
}

function toStock(row: Database["public"]["Views"]["product_stock"]["Row"]): ProductStock {
  return {
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    defaultUnit: row.default_unit,
    lowStockQuantity: row.low_stock_quantity,
    quantity: row.quantity ?? 0,
    batchCount: row.batch_count ?? 0,
    isLow: row.is_low ?? false,
  };
}

/** Matches how `private.search_key` stores names, and takes % and _ as ordinary characters. */
function searchPattern(text: string): string {
  const key = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return `%${key.replace(/[\\%_]/g, "\\$&")}%`;
}

/** What is in stock, shelf by shelf. */
export async function listItems(
  householdId: string,
  { q, category, place, show, sort, page }: InventoryFilters,
): Promise<{ items: InventoryItem[]; total: number }> {
  const supabase = await createClient();
  let query = supabase
    .from("inventory_items")
    .select("*", { count: "exact" })
    .eq("household_id", householdId);
  if (q) query = query.like("search_text", searchPattern(q));
  if (category) query = query.eq("category_id", category);
  if (place) query = query.eq("location_id", place);
  if (show === "soon") query = query.in("freshness", NEEDS_USING);
  if (show === "past") query = query.in("freshness", PAST);

  query = query.order("location_order").order("location_name");
  if (sort === "recent") query = query.order("created_at", { ascending: false });
  if (sort === "date") query = query.order("use_by_date", { nullsFirst: false });
  const from = (page - 1) * INVENTORY_PAGE_SIZE;
  const { data, error, count } = await query
    .order("product_name")
    .order("use_by_date", { nullsFirst: false })
    .order("id")
    .range(from, from + INVENTORY_PAGE_SIZE - 1);
  if (error) {
    // Asking for a page past the end is an empty page, not a failure.
    if (error.code === "PGRST103") return { items: [], total: count ?? 0 };
    throw new LoadError("inventory", error);
  }
  return { items: data.map(toItem), total: count ?? data.length };
}

/** The soonest dates first, for the dashboard. */
export async function listItemsToUse(householdId: string, limit: number) {
  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("inventory_items")
    .select("*", { count: "exact" })
    .eq("household_id", householdId)
    .in("freshness", NEEDS_USING)
    .order("use_by_date")
    .order("product_name")
    .limit(limit);
  if (error) throw new LoadError("items to use soon", error);
  return { items: data.map(toItem), total: count ?? data.length };
}

export async function listProductItems(householdId: string, productId: string): Promise<InventoryItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("household_id", householdId)
    .eq("product_id", productId)
    .order("use_by_date", { nullsFirst: false })
    .order("created_at");
  if (error) throw new LoadError("product batches", error);
  return data.map(toItem);
}

/** Products that are running low, or that there is none of. */
export async function listStock(
  householdId: string,
  {
    only,
    q,
    category,
    limit = INVENTORY_PAGE_SIZE,
  }: { only: "low" | "out"; q?: string; category?: string; limit?: number },
): Promise<{ products: ProductStock[]; total: number }> {
  const supabase = await createClient();
  let query = supabase.from("product_stock").select("*", { count: "exact" }).eq("household_id", householdId);
  query = only === "low" ? query.eq("is_low", true) : query.eq("batch_count", 0);
  if (q) query = query.like("search_text", searchPattern(q));
  if (category) query = query.eq("category_id", category);
  const { data, error, count } = await query.order("name").limit(limit);
  if (error) throw new LoadError("stock", error);
  return { products: data.map(toStock), total: count ?? data.length };
}

export async function findProduct(householdId: string, productId: string): Promise<ProductStock | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_stock")
    .select("*")
    .eq("household_id", householdId)
    .eq("id", productId)
    .maybeSingle();
  if (error) throw new LoadError("product", error);
  return data ? toStock(data) : undefined;
}

export async function listMovements(
  householdId: string,
  productId: string,
  { limit, page = 1 }: { limit: number; page?: number },
): Promise<{ movements: Movement[]; hasMore: boolean }> {
  const supabase = await createClient();
  const from = (page - 1) * limit;
  const { data, error } = await supabase
    .from("inventory_movements")
    .select(
      `id, kind, quantity_change, quantity_after, reason, undoes_id, actor_name, created_at,
      batch:inventory_batches!inner (unit),
      destination:storage_locations!inventory_movements_to_location_fkey (name)`,
    )
    .eq("household_id", householdId)
    .eq("inventory_batches.product_id", productId)
    .order("created_at", { ascending: false })
    .order("position", { ascending: false })
    .range(from, from + limit);
  if (error) throw new LoadError("product history", error);

  return {
    movements: data.slice(0, limit).map((row) => ({
      id: row.id,
      kind: row.kind,
      quantityChange: row.quantity_change,
      quantityAfter: row.quantity_after,
      unit: row.batch.unit,
      toLocationName: row.destination?.name ?? null,
      reason: row.reason,
      isUndo: row.undoes_id !== null,
      actorName: row.actor_name,
      createdAt: row.created_at,
    })),
    hasMore: data.length > limit,
  };
}

export interface KnownProduct {
  id: string;
  name: string;
  categoryId: string;
  defaultUnit: MeasurementUnit;
  quantity: number;
  /** Where the last one is or was kept. */
  locationId?: string;
  /** How much was added last time. */
  lastAmount?: { quantity: number; unit: MeasurementUnit };
  /** In the household's most recent thousand purchases. */
  timesAdded: number;
}

/** What the add forms suggest, so the same thing keeps one name, unit and usual place. */
export async function listKnownProducts(householdId: string): Promise<KnownProduct[]> {
  const supabase = await createClient();
  const [products, added] = await Promise.all([
    supabase
      .from("product_stock")
      .select("id, name, category_id, default_unit, quantity")
      .eq("household_id", householdId)
      .order("name")
      .limit(1000),
    supabase
      .from("inventory_movements")
      .select(
        `quantity_change,
        batch:inventory_batches!inner (product_id, location_id, unit, place:storage_locations!inner (archived_at))`,
      )
      .eq("household_id", householdId)
      .eq("kind", "added")
      .is("undoes_id", null)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  if (products.error) throw new LoadError("products", products.error);
  if (added.error) throw new LoadError("usual groceries", added.error);

  const usual = new Map<string, Pick<KnownProduct, "locationId" | "lastAmount" | "timesAdded">>();
  for (const { quantity_change, batch } of added.data) {
    const known = usual.get(batch.product_id) ?? { timesAdded: 0 };
    known.timesAdded += 1;
    known.lastAmount ??= { quantity: quantity_change, unit: batch.unit };
    if (!batch.place.archived_at) known.locationId ??= batch.location_id;
    usual.set(batch.product_id, known);
  }
  return products.data.map((row) => ({
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    defaultUnit: row.default_unit,
    quantity: row.quantity ?? 0,
    ...(usual.get(row.id) ?? { timesAdded: 0 }),
  }));
}

/**
 * What is on the shelves already, so a receipt or a shopping list doesn't add it again. Two
 * receipts are two purchases, so while checking one, what came from another doesn't count.
 */
export async function listAddedAlready(
  householdId: string,
  { ignoreReceipts = false }: { ignoreReceipts?: boolean } = {},
): Promise<AddedAlready[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_batches")
    .select("product_id, purchased_on, line:purchase_items (purchase:purchases (source))")
    .eq("household_id", householdId)
    .gt("quantity", 0)
    .not("purchased_on", "is", null)
    .order("purchased_on", { ascending: false })
    .limit(500);
  if (error) throw new LoadError("recent groceries", error);
  return data.flatMap(({ product_id, purchased_on, line }) =>
    !purchased_on || (ignoreReceipts && line?.purchase.source === "receipt")
      ? []
      : [{ productId: product_id, purchasedOn: purchased_on }],
  );
}

const USUAL_COUNT = 6;

/** Bought at least twice, and there is somewhere to put it. The most frequent ones first. */
export function pickUsual(products: KnownProduct[]): KnownProduct[] {
  return products
    .filter(({ timesAdded, lastAmount, locationId }) => timesAdded >= 2 && lastAmount && locationId)
    .sort((a, b) => b.timesAdded - a.timesAdded)
    .slice(0, USUAL_COUNT);
}
