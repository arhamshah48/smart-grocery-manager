import "server-only";
import type { MeasurementUnit } from "@/constants/units";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/utilities/calendar";
import type { WantedAlready } from "@/lib/utilities/purchase-review";
import type { PutAwayDetails } from "@/lib/validation/purchases";
import type { NewShoppingItem, ShoppingItemDetails } from "@/lib/validation/shopping";
import type { Household } from "@/services/households/household-service";
import { listStock } from "@/services/inventory/inventory-service";
import { reviewedLines } from "@/services/purchases/reviewed-lines";
import type { Database } from "@/types/database";

export interface ShoppingList {
  id: string;
  name: string;
  toBuy: number;
  inBasket: number;
}

export interface ShoppingItem {
  id: string;
  name: string;
  productId: string | null;
  quantity: number | null;
  unit: MeasurementUnit | null;
  note: string | null;
  categoryId: string;
  categoryName: string;
  boughtAt: string | null;
  boughtBy: string | null;
}

const toItem = (row: Database["public"]["Views"]["open_shopping_items"]["Row"]): ShoppingItem => ({
  id: row.id,
  name: row.name ?? "",
  productId: row.product_id,
  quantity: row.quantity,
  unit: row.unit,
  note: row.note,
  categoryId: row.category_id,
  categoryName: row.category_name,
  boughtAt: row.purchased_at,
  boughtBy: row.purchased_by_name,
});

/** Oldest first, so the list a household started with stays in front. */
export async function listShoppingLists(householdId: string): Promise<ShoppingList[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("open_shopping_lists")
    .select("id, name, to_buy_count, in_basket_count")
    .eq("household_id", householdId)
    .order("created_at")
    .order("id");
  if (error) throw new LoadError("shopping lists", error);
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    toBuy: row.to_buy_count,
    inBasket: row.in_basket_count,
  }));
}

/** In the order of the household's categories, which is roughly the way through a store. */
export async function listShoppingItems(householdId: string, listId: string): Promise<ShoppingItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("open_shopping_items")
    .select("*")
    .eq("household_id", householdId)
    .eq("list_id", listId)
    .order("category_order")
    .order("category_name")
    .order("name")
    .limit(300);
  if (error) throw new LoadError("shopping list", error);
  return data.map(toItem);
}

/** Everything on any list, for pages that show whether something is on one already. */
export async function listWanted(
  household: Pick<Household, "id" | "timezone">,
): Promise<(WantedAlready & { listId: string })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("open_shopping_items")
    .select("list_id, name, product_id, created_at, purchased_at")
    .eq("household_id", household.id)
    .limit(1000);
  if (error) throw new LoadError("shopping lists", error);
  const dayOf = (time: string) => todayIn(household.timezone, new Date(time));
  return data.map((row) => ({
    listId: row.list_id,
    name: row.name ?? "",
    productId: row.product_id,
    addedOn: dayOf(row.created_at),
    boughtOn: row.purchased_at && dayOf(row.purchased_at),
  }));
}

export interface Suggestion {
  name: string;
  quantity: number | null;
  unit: MeasurementUnit | null;
}

export interface ShoppingSuggestions {
  runningLow: Suggestion[];
  ranOut: Suggestion[];
  boughtBefore: Suggestion[];
  /** Everything that left a list together the last time, whatever else it is suggested for. */
  lastShop: Suggestion[];
}

const SUGGESTION_COUNT = 10;

/** What this household may want again and doesn't have on a list yet. */
export async function suggestItems(householdId: string, wanted: { name: string }[]) {
  const supabase = await createClient();
  const [low, out, before] = await Promise.all([
    listStock(householdId, { only: "low" }),
    listStock(householdId, { only: "out" }),
    supabase
      .from("bought_before")
      .select("name, quantity, unit, trip_id, last_bought_at, times_bought")
      .eq("household_id", householdId)
      .order("last_bought_at", { ascending: false })
      .order("name")
      .limit(300),
  ]);
  if (before.error) throw new LoadError("earlier shopping", before.error);
  return pickSuggestions({
    low: low.products,
    out: out.products,
    before: before.data.map((row) => ({
      name: row.name ?? "",
      quantity: row.quantity,
      unit: row.unit,
      tripId: row.trip_id,
      timesBought: row.times_bought,
    })),
    wanted,
  });
}

/** Each thing is suggested once, under the most pressing reason. */
export function pickSuggestions({
  low,
  out,
  before,
  wanted,
}: {
  low: { name: string }[];
  out: { name: string }[];
  /** The most recent first. */
  before: (Suggestion & { tripId: string | null; timesBought: number })[];
  wanted: { name: string }[];
}): ShoppingSuggestions {
  const onList = new Set(wanted.map(({ name }) => name.toLowerCase()));
  const taken = new Set(onList);
  const take = <T extends { name: string }>(things: T[]): T[] =>
    things
      .filter(({ name }) => !taken.has(name.toLowerCase()))
      .slice(0, SUGGESTION_COUNT)
      .map((thing) => {
        taken.add(thing.name.toLowerCase());
        return thing;
      });
  const nameOnly = ({ name }: { name: string }): Suggestion => ({ name, quantity: null, unit: null });
  const lastTripId = before[0]?.tripId;

  return {
    runningLow: take(low).map(nameOnly),
    ranOut: take(out).map(nameOnly),
    boughtBefore: take([...before].sort((a, b) => b.timesBought - a.timesBought)).map(toSuggestion),
    lastShop: before
      .filter(({ tripId, name }) => tripId === lastTripId && !onList.has(name.toLowerCase()))
      .map(toSuggestion),
  };
}

const toSuggestion = ({ name, quantity, unit }: Suggestion): Suggestion => ({ name, quantity, unit });

export async function createShoppingList(householdId: string, name: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_shopping_list", { p_household_id: householdId, p_name: name });
  return error ? failureFrom("shopping.createList", error) : success();
}

export async function renameShoppingList(listId: string, name: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_shopping_list", { p_list_id: listId, p_name: name });
  return error ? failureFrom("shopping.renameList", error) : success();
}

export async function removeShoppingList(listId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_shopping_list", { p_list_id: listId });
  return error ? failureFrom("shopping.removeList", error) : success();
}

/** `added` leaves out what was on the list already. */
export async function addShoppingItems(
  listId: string,
  items: NewShoppingItem[],
): Promise<ActionResult<{ added: number }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_shopping_items", {
    p_list_id: listId,
    p_items: items.map(({ id, name, quantity, unit, note, categoryId }) => ({
      id,
      name,
      quantity: quantity ?? null,
      unit: unit ?? null,
      note: note ?? null,
      category_id: categoryId ?? null,
    })),
  });
  return error ? failureFrom("shopping.add", error) : success({ added: data });
}

export async function updateShoppingItem(
  itemId: string,
  { name, quantity, unit, note, categoryId }: ShoppingItemDetails,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_shopping_item", {
    p_item_id: itemId,
    p_name: name,
    p_quantity: quantity,
    p_unit: unit,
    p_note: note,
    p_category_id: categoryId,
  });
  return error ? failureFrom("shopping.edit", error) : success();
}

export async function setShoppingItemBought(itemId: string, isBought: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_shopping_item_bought", {
    p_item_id: itemId,
    p_is_bought: isBought,
  });
  return error ? failureFrom("shopping.tick", error) : success();
}

export async function removeShoppingItem(itemId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_shopping_item", { p_item_id: itemId });
  return error ? failureFrom("shopping.remove", error) : success();
}

/** Takes the basket off the list, and puts it in the inventory, all together or not at all. */
export async function finishShopping(
  household: Pick<Household, "timezone">,
  { listId, requestId }: { listId: string; requestId: string },
  { storeName, purchasedOn, discountTotal, taxes, total, paymentMethod, lines }: PutAwayDetails,
  { allowDuplicate }: { allowDuplicate: boolean },
): Promise<ActionResult> {
  if (purchasedOn > todayIn(household.timezone)) {
    return failure("invalid", { purchasedOn: "That day hasn't come yet." });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_shopping", {
    p_list_id: listId,
    p_request_id: requestId,
    p_purchased_on: purchasedOn,
    p_items: reviewedLines(lines),
    ...(total !== undefined && {
      p_total: total,
      p_store_name: storeName,
      p_discount_total: discountTotal,
      p_taxes: taxes.map(({ label, amount }) => ({ label, amount })),
      p_payment_method: paymentMethod,
      p_allow_duplicate: allowDuplicate,
    }),
  });
  return error ? failureFrom("shopping.finish", error) : success();
}
