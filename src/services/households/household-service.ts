import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DEFAULT_REGION, findRegion } from "@/constants/regions";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { canDeleteHousehold, type HouseholdRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { HouseholdSettings } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { deleteAllReceiptFiles } from "@/services/receipts/receipt-files";

export interface Household {
  id: string;
  name: string;
  /** The signed-in user's role in it. */
  role: HouseholdRole;
  memberId: string;
  countryCode: string;
  currencyCode: string;
  locale: string;
  timezone: string;
  measurementSystem: HouseholdSettings["measurementSystem"];
  weekStartsOn: number;
  /** How many days before its date something counts as urgent, and as soon. */
  urgentDays: number;
  soonDays: number;
  /** The lowest role that can see what things cost. */
  moneyMinRole: HouseholdRole;
  /** Where to look up store prices. Nothing when they are off. */
  priceCity: string | null;
}

/** Remembers which household is open on this device. Always checked against real membership. */
const HOUSEHOLD_COOKIE = "sgm-household";

export const listMyHouseholds = cache(async (): Promise<Household[]> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .select(
      `id, role, household:households!inner (
        id, name, country_code, currency_code, locale, timezone,
        preferences:household_preferences!inner (
          measurement_system, week_starts_on, urgent_days, soon_days, money_min_role,
          price_city
        )
      )`,
    )
    .eq("user_id", user.id)
    .order("created_at");
  if (error) throw new LoadError("households", error);

  return data.map(({ id, role, household }) => ({
    id: household.id,
    name: household.name,
    role,
    memberId: id,
    countryCode: household.country_code,
    currencyCode: household.currency_code,
    locale: household.locale,
    timezone: household.timezone,
    measurementSystem: household.preferences.measurement_system === "imperial" ? "imperial" : "metric",
    weekStartsOn: household.preferences.week_starts_on,
    urgentDays: household.preferences.urgent_days,
    soonDays: household.preferences.soon_days,
    moneyMinRole: household.preferences.money_min_role,
    priceCity: household.preferences.price_city,
  }));
});

/** The open household, or a trip to create one for people who don't belong to any yet. */
export const requireHousehold = cache(async (): Promise<Household> => {
  const households = await listMyHouseholds();
  const chosenId = (await cookies()).get(HOUSEHOLD_COOKIE)?.value;
  const household = households.find(({ id }) => id === chosenId) ?? households[0];
  if (!household) redirect("/households/new");
  return household;
});

async function rememberHousehold(id: string) {
  (await cookies()).set(HOUSEHOLD_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function openHousehold(id: string): Promise<ActionResult> {
  const households = await listMyHouseholds();
  if (!households.some((household) => household.id === id)) return failure("not_found");
  await rememberHousehold(id);
  return success();
}

/** The settings as the database takes them. The region decides the currency and language. */
function settingsArguments(settings: HouseholdSettings) {
  const region = findRegion(settings.countryCode) ?? DEFAULT_REGION;
  return {
    p_name: settings.name,
    p_country_code: region.countryCode,
    p_currency_code: region.currencyCode,
    p_locale: region.locale,
    p_timezone: settings.timezone,
    p_measurement_system: settings.measurementSystem,
    p_week_starts_on: settings.weekStartsOn,
  };
}

export async function createHousehold(settings: HouseholdSettings): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_household", settingsArguments(settings));
  if (error) return failureFrom("households.create", error);
  await rememberHousehold(data);
  return success();
}

export async function updateHousehold(id: string, settings: HouseholdSettings): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_household_settings", {
    p_household_id: id,
    ...settingsArguments(settings),
  });
  return error ? failureFrom("households.update", error) : success();
}

export async function setMoneyVisibility(id: string, minimumRole: HouseholdRole): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_money_visibility", {
    p_household_id: id,
    p_minimum_role: minimumRole,
  });
  return error ? failureFrom("households.moneyVisibility", error) : success();
}

export async function deleteHousehold(id: string): Promise<ActionResult> {
  // Files can't be brought back, so this comes before touching them. The database checks it too.
  const role = (await listMyHouseholds()).find((household) => household.id === id)?.role;
  if (!role) return failure("not_found");
  if (!canDeleteHousehold(role)) return failure("forbidden");
  const files = await deleteAllReceiptFiles(id);
  if (!files.ok) return files;

  const supabase = await createClient();
  // Without the right role nothing matches, which `single` reports as an error.
  const { error } = await supabase.from("households").delete().eq("id", id).select("id").single();
  return error ? failureFrom("households.delete", error) : success();
}

export async function acceptInvitation(token: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_household_invitation", { p_token: token });
  if (error) return failureFrom("invitations.accept", error);
  await rememberHousehold(data);
  return success();
}
