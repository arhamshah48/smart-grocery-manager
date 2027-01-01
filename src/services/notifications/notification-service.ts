import "server-only";
import { cache } from "react";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { buildNotifications, type Notification } from "@/lib/notifications/build";
import { canSeeMoney } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { monthOf, todayIn } from "@/lib/utilities/calendar";
import type { Household } from "@/services/households/household-service";
import { listItemsToUse, listStock } from "@/services/inventory/inventory-service";
import { listMeals } from "@/services/planner/meal-service";
import { listPriceAlerts } from "@/services/prices/price-alert-service";
import { getMonthTotal } from "@/services/purchases/spending-service";

const MOST_OF_A_KIND = 50;

/** Row Level Security only returns the signed-in person's own. */
async function listRead(householdId: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_reads")
    .select("key")
    .eq("household_id", householdId)
    .order("read_at", { ascending: false })
    .limit(1000);
  if (error) throw new LoadError("notifications", error);
  return new Set(data.map(({ key }) => key));
}

export type ReadableNotification = Notification & { isRead: boolean };

export const listNotifications = cache(async (household: Household): Promise<ReadableNotification[]> => {
  const today = todayIn(household.timezone);
  const [toUse, low, meals, month, prices, read] = await Promise.all([
    listItemsToUse(household.id, MOST_OF_A_KIND),
    listStock(household.id, { only: "low", limit: MOST_OF_A_KIND }),
    listMeals(household.id, today, today),
    canSeeMoney(household) ? getMonthTotal(household, monthOf(today)) : undefined,
    listPriceAlerts(household),
    listRead(household.id),
  ]);
  return buildNotifications({
    today,
    locale: household.locale,
    items: toUse.items,
    low: low.products,
    meals,
    prices,
    ...(month && month.budget !== null && { budget: { spent: month.spent, amount: month.budget } }),
  }).map((notification) => ({ ...notification, isRead: read.has(notification.key) }));
});

/** For the bell. Every page has one, so a failure only leaves the number off. */
export async function countUnread(household: Household): Promise<number> {
  try {
    return (await listNotifications(household)).filter(({ isRead }) => !isRead).length;
  } catch (error) {
    logError("notifications.count", error);
    return 0;
  }
}

export async function markRead(householdId: string, keys: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notifications_read", {
    p_household_id: householdId,
    p_keys: keys,
  });
  return error ? failureFrom("notifications.read", error) : success();
}
