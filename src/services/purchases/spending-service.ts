import "server-only";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { addMonths } from "@/lib/utilities/calendar";
import type { Household } from "@/services/households/household-service";
import type { Database } from "@/types/database";

type Payer = Pick<Household, "id" | "currencyCode">;

export interface SpendingPart {
  /** A category, or what isn't one: tax, money off, and money that no line explains. */
  kind: Database["public"]["Enums"]["expense_kind"];
  name: string | null;
  amount: number;
}

export interface StoreSpending {
  name: string | null;
  amount: number;
  purchaseCount: number;
}

/** What was spent from the first to the last day of one month. The database adds it all up. */
export interface MonthSpending {
  spent: number;
  purchaseCount: number;
  budget: number | null;
  parts: SpendingPart[];
  stores: StoreSpending[];
}

/** Budgets hold from their month until the next one, so this looks back for the latest. */
export async function findBudget({ id, currencyCode }: Payer, month: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("budgets")
    .select("amount")
    .eq("household_id", id)
    .eq("currency_code", currencyCode)
    .lte("starts_on", month)
    .order("starts_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new LoadError("budget", error);
  return data?.amount ?? null;
}

/** Amounts in another currency can't be added to these, so they are left out. */
export async function getMonthTotal(household: Payer, month: string) {
  const supabase = await createClient();
  const [total, budget] = await Promise.all([
    supabase
      .from("monthly_spending")
      .select("amount, purchase_count")
      .eq("household_id", household.id)
      .eq("currency_code", household.currencyCode)
      .eq("month", month)
      .maybeSingle(),
    findBudget(household, month),
  ]);
  if (total.error) throw new LoadError("spending", total.error);
  return { spent: total.data?.amount ?? 0, purchaseCount: total.data?.purchase_count ?? 0, budget };
}

export async function getMonthSpending(household: Payer, month: string): Promise<MonthSpending> {
  const supabase = await createClient();
  const [total, parts, stores] = await Promise.all([
    getMonthTotal(household, month),
    supabase
      .from("monthly_category_spending")
      .select("kind, category_name, amount")
      .eq("household_id", household.id)
      .eq("currency_code", household.currencyCode)
      .eq("month", month)
      .order("amount", { ascending: false }),
    supabase
      .from("monthly_store_spending")
      .select("store_name, amount, purchase_count")
      .eq("household_id", household.id)
      .eq("currency_code", household.currencyCode)
      .eq("month", month)
      .order("amount", { ascending: false })
      .limit(50),
  ]);
  if (parts.error) throw new LoadError("spending by category", parts.error);
  if (stores.error) throw new LoadError("spending by store", stores.error);
  return {
    ...total,
    parts: parts.data.map(({ kind, category_name, amount }) => ({
      kind: kind ?? "unsorted",
      name: category_name,
      amount: amount ?? 0,
    })),
    stores: stores.data.map(({ store_name, amount, purchase_count }) => ({
      name: store_name,
      amount: amount ?? 0,
      purchaseCount: purchase_count ?? 0,
    })),
  };
}

export interface MonthTotal {
  month: string;
  spent: number;
}

/** The months up to and including this one, starting at the first with any spending. */
export async function listMonthTotals(
  household: Payer,
  { until, count }: { until: string; count: number },
): Promise<MonthTotal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("monthly_spending")
    .select("month, amount")
    .eq("household_id", household.id)
    .eq("currency_code", household.currencyCode)
    .gte("month", addMonths(until, 1 - count))
    .lte("month", until)
    .order("month");
  if (error) throw new LoadError("spending by month", error);
  return fillMonths(
    data.map(({ month, amount }) => ({ month: month ?? until, spent: amount ?? 0 })),
    until,
  );
}

/** A month without any purchases was a month of zero, which a chart should show. */
export function fillMonths(totals: MonthTotal[], until: string): MonthTotal[] {
  const spent = new Map(totals.map((total) => [total.month, total.spent]));
  const months: MonthTotal[] = [];
  for (let month = totals[0]?.month; month && month <= until; month = addMonths(month, 1)) {
    months.push({ month, spent: spent.get(month) ?? 0 });
  }
  return months;
}

export async function hasOtherCurrencies({ id, currencyCode }: Payer, month: string): Promise<boolean> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("monthly_spending")
    .select("month", { count: "exact", head: true })
    .eq("household_id", id)
    .eq("month", month)
    .neq("currency_code", currencyCode);
  if (error) throw new LoadError("spending", error);
  return (count ?? 0) > 0;
}

/** From the current month on. Without an amount, there is no budget any more. */
export async function setBudget(householdId: string, amount?: number): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_budget", { p_household_id: householdId, p_amount: amount });
  return error ? failureFrom("budgets.set", error) : success();
}
