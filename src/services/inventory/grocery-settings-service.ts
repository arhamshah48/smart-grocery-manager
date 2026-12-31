import "server-only";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { DateWarnings } from "@/lib/validation/inventory";

/** The two lists each household can change: categories, and the places things are kept. */
export type GroceryList = "categories" | "places";

export interface ListEntry {
  id: string;
  name: string;
  /** Which of the ones every household starts with this is, whatever it is called now. */
  key: string | null;
  /** "Other" always stays, so there is somewhere for everything. */
  isRequired: boolean;
}

export interface Place extends ListEntry {
  /** How many batches are there now. */
  itemCount: number;
}

export async function listCategories(householdId: string): Promise<ListEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_categories")
    .select("id, key, name")
    .eq("household_id", householdId)
    .order("sort_order")
    .order("name");
  if (error) throw new LoadError("categories", error);
  return data.map(({ id, key, name }) => ({ id, key, name, isRequired: key === "other" }));
}

export async function listPlaces(householdId: string): Promise<Place[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("storage_locations")
    .select("id, key, name, inventory_batches (count)")
    .eq("household_id", householdId)
    .is("archived_at", null)
    .gt("inventory_batches.quantity", 0)
    .order("sort_order")
    .order("name");
  if (error) throw new LoadError("places", error);
  return data.map(({ id, key, name, inventory_batches }) => ({
    id,
    key,
    name,
    isRequired: key === "other",
    itemCount: inventory_batches[0]?.count ?? 0,
  }));
}

const TABLES = { categories: "product_categories", places: "storage_locations" } as const;

export async function addListEntry(
  list: GroceryList,
  householdId: string,
  name: string,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from(TABLES[list]).insert({ household_id: householdId, name });
  return error ? failureFrom(`${list}.add`, error) : success();
}

export async function renameListEntry(list: GroceryList, id: string, name: string): Promise<ActionResult> {
  const supabase = await createClient();
  // Without the right role nothing matches, which `single` reports as an error.
  const { error } = await supabase.from(TABLES[list]).update({ name }).eq("id", id).select("id").single();
  return error ? failureFrom(`${list}.rename`, error) : success();
}

export async function removeListEntry(list: GroceryList, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } =
    list === "categories"
      ? await supabase.rpc("remove_product_category", { p_category_id: id })
      : await supabase.rpc("remove_storage_location", { p_location_id: id });
  return error ? failureFrom(`${list}.remove`, error) : success();
}

export async function updateDateWarnings(
  householdId: string,
  { urgentDays, soonDays }: DateWarnings,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("household_preferences")
    .update({ urgent_days: urgentDays, soon_days: soonDays })
    .eq("household_id", householdId)
    .select("household_id")
    .single();
  return error ? failureFrom("households.dateWarnings", error) : success();
}
