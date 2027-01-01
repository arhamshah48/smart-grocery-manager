import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Talks to the local Supabase stack the way anyone on the internet could: over HTTP, with the
 * public key. Nothing here uses a secret key, so these tests can't pass by skipping the rules.
 */
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const MAILPIT = "http://127.0.0.1:54324/api/v1";

if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
  throw new Error(
    "These tests create accounts, so they only run against a local Supabase. Run: npm run env:local",
  );
}

export type Client = SupabaseClient<Database>;
export const PASSWORD = "correct horse battery";

export function anonymousClient(): Client {
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function newEmail(name: string): string {
  return `${name.toLowerCase().replace(/\W+/g, "-")}-${randomUUID().slice(0, 8)}@example.com`;
}

export interface TestPerson {
  id: string;
  name: string;
  email: string;
  client: Client;
}

/** Signs up and confirms the address through the emailed link, as a person would. */
export async function createPerson(name: string, email = newEmail(name)): Promise<TestPerson> {
  const client = anonymousClient();
  const signUp = await client.auth.signUp({
    email,
    password: PASSWORD,
    options: { data: { display_name: name } },
  });
  if (signUp.error) throw signUp.error;

  const link = new URL(await emailedLink(email));
  const { data, error } = await client.auth.verifyOtp({
    type: "email",
    // Just after starting, Supabase can send its own email before it has read ours. Its link
    // has the same value under another name.
    token_hash: link.searchParams.get("token_hash") ?? link.searchParams.get("token") ?? "",
  });
  if (error || !data.user) throw error ?? new Error("The confirmation link didn't sign anyone in");
  return { id: data.user.id, name, email, client };
}

export async function createHousehold({ client }: TestPerson, name: string): Promise<string> {
  const { data, error } = await client.rpc("create_household", {
    p_name: name,
    p_country_code: "CA",
    p_currency_code: "CAD",
    p_locale: "en-CA",
    p_timezone: "America/Toronto",
    p_measurement_system: "metric",
    p_week_starts_on: 0,
  });
  if (error) throw error;
  return data;
}

/** Recipes are only shown once a household has said this. */
export async function chooseKitchen(
  { client }: TestPerson,
  householdId: string,
  kitchen: "vegetarian" | "jain",
): Promise<void> {
  const { error } = await client.rpc("choose_kitchen", {
    p_household_id: householdId,
    p_kitchen: kitchen,
    p_staples: ["salt", "black_pepper", "water", "oil", "sugar"],
  });
  if (error) throw error;
}

export async function invite(
  inviter: TestPerson,
  householdId: string,
  email: string,
  role: "viewer" | "member" | "administrator",
) {
  const { data, error } = await inviter.client
    .rpc("create_household_invitation", { p_household_id: householdId, p_email: email, p_role: role })
    .single();
  if (error) throw error;
  return data;
}

export async function join(
  person: TestPerson,
  inviter: TestPerson,
  householdId: string,
  role: "viewer" | "member" | "administrator",
) {
  const { token } = await invite(inviter, householdId, person.email, role);
  const { error } = await person.client.rpc("accept_household_invitation", { p_token: token });
  if (error) throw error;
}

interface GroceryOptions {
  quantity?: number;
  unit?: Database["public"]["Enums"]["measurement_unit"];
  place?: string;
  /** Days from today. Leave it out for something with no date on it. */
  daysLeft?: number;
  dateType?: "best_before" | "expiry";
}

/** Puts something on a shelf through the same function the app uses. Six items, unless told otherwise. */
export async function addGroceries(
  { client }: TestPerson,
  householdId: string,
  productName: string,
  {
    quantity = 6,
    unit = "item",
    place = "Refrigerator",
    daysLeft,
    dateType = "best_before",
  }: GroceryOptions = {},
) {
  const location = await client
    .from("storage_locations")
    .select("id")
    .eq("household_id", householdId)
    .eq("name", place)
    .single();
  if (location.error) throw location.error;
  const added = await client.rpc("add_inventory_batch", {
    p_household_id: householdId,
    p_request_id: randomUUID(),
    p_product_name: productName,
    p_location_id: location.data.id,
    p_quantity: quantity,
    p_unit: unit,
    ...(daysLeft !== undefined && { p_date_type: dateType, p_use_by_date: dateIn(daysLeft) }),
  });
  if (added.error) throw added.error;
  const movement = await client
    .from("inventory_movements")
    .select("batch_id, inventory_batches!inner (product_id)")
    .eq("id", added.data)
    .single();
  if (movement.error) throw movement.error;
  return {
    movementId: added.data,
    batchId: movement.data.batch_id,
    productId: movement.data.inventory_batches.product_id,
    locationId: location.data.id,
  };
}

/** A date this many days from today in Toronto, where the test households live. */
export function dateIn(days: number): string {
  const [today] = new Date().toLocaleString("sv-SE", { timeZone: "America/Toronto" }).split(" ");
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The link in the newest email to this address whose subject contains `subject`. */
export async function emailedLink(email: string, subject = "Confirm"): Promise<string> {
  const query = encodeURIComponent(`to:"${email}" subject:"${subject}"`);
  for (let attempt = 0; attempt < 50; attempt++) {
    const { messages } = (await (await fetch(`${MAILPIT}/search?query=${query}`)).json()) as {
      messages: { ID: string }[];
    };
    const newest = messages[0];
    if (newest) {
      const { HTML } = (await (await fetch(`${MAILPIT}/message/${newest.ID}`)).json()) as { HTML: string };
      const href = /href="([^"]+)"/.exec(HTML)?.[1];
      if (href) return href.replaceAll("&amp;", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No "${subject}" email arrived for ${email}`);
}
