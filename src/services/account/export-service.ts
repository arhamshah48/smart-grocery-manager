import "server-only";
import { type ActionResult, failureFrom, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser } from "@/services/auth/session";

/** As many rows as one request may return. */
const PAGE = 1_000;

/** What belongs to a household, with a column that puts its rows in a fixed order. */
const TABLES = {
  household_preferences: "household_id",
  storage_locations: "id",
  product_categories: "id",
  products: "id",
  product_barcodes: "id",
  inventory_batches: "id",
  inventory_batch_prices: "batch_id",
  inventory_movements: "id",
  shopping_lists: "id",
  shopping_items: "id",
  receipts: "id",
  receipt_items: "id",
  purchases: "id",
  purchase_items: "id",
  budgets: "id",
  price_alerts: "id",
  bill_splits: "id",
  bill_split_people: "id",
  food_rules: "household_id",
  recipes: "id",
  favourite_recipes: "recipe_id",
  meal_plans: "id",
  activity_logs: "id",
} as const;

/** Of no use outside the app. */
const INTERNAL = new Set(["request_id", "content_hash", "file_path", "reading_id", "reading_started_at"]);

export async function startExport(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_my_export");
  return error ? failureFrom("account.startExport", error) : success();
}

/**
 * Everything this person can see, as JSON, a part at a time so that it never has to fit in memory.
 * It reads as them, so what their role hides is missing here too. A problem along the way stops
 * the download, which is better than a copy that looks complete.
 */
export async function exportData(user: CurrentUser): Promise<ReadableStream<Uint8Array>> {
  const supabase = await createClient();
  const parts = writeExport(supabase, user);
  const encoder = new TextEncoder();
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await parts.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      } catch (error) {
        logError("account.export", error);
        controller.error(new Error("The export stopped"));
      }
    },
  });
}

type Client = Awaited<ReturnType<typeof createClient>>;

async function* writeExport(supabase: Client, user: CurrentUser): AsyncGenerator<string> {
  const profile = await supabase
    .from("profiles")
    .select("display_name, created_at")
    .eq("id", user.id)
    .single();
  if (profile.error) throw profile.error;
  const memberships = await supabase
    .from("household_members")
    .select("role, household:households!inner (*)")
    .eq("user_id", user.id)
    .order("created_at");
  if (memberships.error) throw memberships.error;

  const account = { email: user.email, ...profile.data };
  yield `{"exported_at":${JSON.stringify(new Date())},"account":${JSON.stringify(account)},"households":[`;
  for (const [index, { role, household }] of memberships.data.entries()) {
    const members = await supabase
      .from("household_members")
      .select("role, created_at, profile:profiles!inner (display_name)")
      .eq("household_id", household.id);
    if (members.error) throw members.error;
    yield `${index ? "," : ""}{"household":${JSON.stringify(household)},"my_role":"${role}","members":${JSON.stringify(members.data)}`;
    for (const [table, order] of Object.entries(TABLES) as [keyof typeof TABLES, string][]) {
      yield `,"${table}":[`;
      for (let from = 0; ; from += PAGE) {
        const columns = table === "recipes" ? "*, ingredients:recipe_ingredients (*)" : "*";
        const { data, error } = await supabase
          .from(table)
          .select(columns)
          .eq("household_id", household.id)
          .order(order)
          .range(from, from + PAGE - 1);
        if (error) throw error;
        if (data.length > 0) yield (from ? "," : "") + JSON.stringify(data, withoutInternal).slice(1, -1);
        if (data.length < PAGE) break;
      }
      yield "]";
    }
    yield "}";
  }
  yield "]}\n";
}

const withoutInternal = (key: string, value: unknown) => (INTERNAL.has(key) ? undefined : value);
