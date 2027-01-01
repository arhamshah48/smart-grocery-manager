import "server-only";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { canChangeGroceries, canManageHousehold } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/utilities/calendar";
import { splitEqually } from "@/lib/utilities/split-equally";
import type { SplitDetails } from "@/lib/validation/splits";
import type { Household } from "@/services/households/household-service";
import { dateOrderFor, parseReceipt, type TextLine } from "@/services/receipts/parse-receipt";
import { readLines } from "@/services/receipts/read-lines";
import { prepareReceiptFile } from "@/services/receipts/receipt-file";

/** What a photo of a bill says, as far as it could be read. */
export interface BillReading {
  storeName?: string;
  billedOn?: string;
  total?: number;
}

export interface Share {
  /** Nobody, when the person has deleted their account or left. */
  userId: string | null;
  name: string | null;
  amount: number;
}

/** A bill shared equally. It says what each share is. Nobody's payments are kept. */
export interface BillSplit {
  id: string;
  storeName: string | null;
  billedOn: string;
  total: number;
  currencyCode: string;
  createdBy: string | null;
  shares: Share[];
}

const COLUMNS = `
  id, store_name, billed_on, total, currency_code, created_by,
  bill_split_people (position, user_id, profile:profiles (display_name))
` as const;

interface Row {
  id: string;
  store_name: string | null;
  billed_on: string;
  total: number;
  currency_code: string;
  created_by: string | null;
  bill_split_people: { position: number; user_id: string | null; profile: { display_name: string } | null }[];
}

function toSplit(row: Row): BillSplit {
  const people = row.bill_split_people.toSorted((a, b) => a.position - b.position);
  const amounts = splitEqually(row.total, people.length);
  return {
    id: row.id,
    storeName: row.store_name,
    billedOn: row.billed_on,
    total: row.total,
    currencyCode: row.currency_code,
    createdBy: row.created_by,
    shares: people.map(({ user_id, profile }, index) => ({
      userId: user_id,
      name: profile?.display_name ?? null,
      amount: amounts[index] ?? 0,
    })),
  };
}

/** The latest ones this person may see: all of them, or only those they share. */
export async function listSplits(householdId: string, limit: number): Promise<BillSplit[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bill_splits")
    .select(COLUMNS)
    .eq("household_id", householdId)
    .order("billed_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new LoadError("splits", error);
  return data.map(toSplit);
}

export async function findSplit(householdId: string, splitId: string): Promise<BillSplit | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bill_splits")
    .select(COLUMNS)
    .eq("household_id", householdId)
    .eq("id", splitId)
    .maybeSingle();
  if (error) throw new LoadError("split", error);
  return data ? toSplit(data) : undefined;
}

/** Reads the store, day and total for someone to check. The file is not kept anywhere. */
export async function readBill(
  household: Pick<Household, "id" | "timezone" | "locale">,
  upload: Uint8Array,
): Promise<ActionResult<BillReading>> {
  const supabase = await createClient();
  // Also checks that this person may do it, before any work is done on the file.
  const { error } = await supabase.rpc("count_bill_reading", { p_household_id: household.id });
  if (error) return failureFrom("splits.count_reading", error);

  const file = await prepareReceiptFile(upload);
  if (!file.ok) return file;
  let lines: TextLine[];
  try {
    lines = await readLines(file.data.type, file.data.bytes);
  } catch (cause) {
    logError("splits.read", cause);
    return failure("bill_unreadable");
  }
  const { storeName, purchasedOn, total } = parseReceipt(lines, {
    today: todayIn(household.timezone),
    dateOrder: dateOrderFor(household.locale),
  });
  if (!storeName && !purchasedOn && !total) return failure("bill_unreadable");
  return success({ storeName, billedOn: purchasedOn, total });
}

export async function createSplit(
  household: Pick<Household, "id" | "timezone">,
  requestId: string,
  { storeName, billedOn, total, people }: SplitDetails,
): Promise<ActionResult<{ splitId: string }>> {
  if (billedOn > todayIn(household.timezone)) {
    return failure("invalid", { billedOn: "That day hasn't come yet." });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_bill_split", {
    p_household_id: household.id,
    p_request_id: requestId,
    p_store_name: storeName,
    p_billed_on: billedOn,
    p_total: total,
    p_people: people,
  });
  return error ? failureFrom("splits.create", error) : success({ splitId: data });
}

/** The same rule as in the database, to decide whether to offer it. */
export const canDeleteSplit = (
  { createdBy }: Pick<BillSplit, "createdBy">,
  { userId, role }: { userId: string; role: Household["role"] },
) => canManageHousehold(role) || (createdBy === userId && canChangeGroceries(role));

export async function deleteSplit(splitId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_bill_split", { p_split_id: splitId });
  return error ? failureFrom("splits.delete", error) : success();
}
