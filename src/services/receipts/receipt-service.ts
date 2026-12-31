import "server-only";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/utilities/calendar";
import type { ReceiptReview } from "@/lib/validation/receipts";
import type { Household } from "@/services/households/household-service";
import type { Database } from "@/types/database";
import { dateOrderFor, parseReceipt, type TextLine } from "./parse-receipt";
import { readPdf } from "./read-pdf";
import { prepareReceiptFile } from "./receipt-file";
import { deleteReceiptFile, loadReceiptFile, storeReceiptFile } from "./receipt-files";
import { textReader } from "./text-reader";

type Tables = Database["public"]["Tables"];
export type ReceiptStatus = Database["public"]["Enums"]["receipt_status"];
export type ReceiptFailure = "unreadable" | "file_missing" | "reader_failed";

export interface Receipt {
  id: string;
  status: ReceiptStatus;
  failureReason: ReceiptFailure | null;
  fileType: string;
  filePath: string;
  storeName: string | null;
  purchasedOn: string | null;
  discountTotal: number;
  taxes: TaxLine[];
  total: number | null;
  purchaseId: string | null;
  uploadedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaxLine {
  label: string;
  amount: number;
}

/** What someone in the household confirmed. */
export interface Purchase {
  storeName: string | null;
  purchasedOn: string;
  discountTotal: number;
  taxes: TaxLine[];
  total: number;
  currencyCode: string;
  items: {
    id: string;
    description: string;
    productId: string | null;
    quantity: number | null;
    unit: Database["public"]["Enums"]["measurement_unit"] | null;
    lineTotal: number | null;
  }[];
}

const toReceipt = (row: Tables["receipts"]["Row"]): Receipt => ({
  id: row.id,
  status: row.status,
  failureReason: row.failure_reason as ReceiptFailure | null,
  fileType: row.file_type,
  filePath: row.file_path ?? "",
  storeName: row.store_name,
  purchasedOn: row.purchased_on,
  discountTotal: row.discount_total ?? 0,
  // The database only accepts this shape.
  taxes: row.taxes as unknown as TaxLine[],
  total: row.total,
  purchaseId: row.purchase_id,
  uploadedBy: row.uploaded_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export async function listReceipts(householdId: string, limit: number): Promise<Receipt[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("receipts")
    .select("*")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new LoadError("receipts", error);
  return data.map(toReceipt);
}

export async function findReceipt(householdId: string, receiptId: string): Promise<Receipt | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("receipts")
    .select("*")
    .eq("household_id", householdId)
    .eq("id", receiptId)
    .maybeSingle();
  if (error) throw new LoadError("receipt", error);
  return data ? toReceipt(data) : undefined;
}

export async function findPurchase(householdId: string, purchaseId: string): Promise<Purchase | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("*, purchase_items (*)")
    .eq("household_id", householdId)
    .eq("id", purchaseId)
    .order("position", { referencedTable: "purchase_items" })
    .maybeSingle();
  if (error) throw new LoadError("purchase", error);
  if (!data) return undefined;
  return {
    storeName: data.store_name,
    purchasedOn: data.purchased_on,
    discountTotal: data.discount_total,
    taxes: data.taxes as unknown as TaxLine[],
    total: data.total,
    currencyCode: data.currency_code,
    items: data.purchase_items.map((item) => ({
      id: item.id,
      description: item.description,
      productId: item.product_id,
      quantity: item.quantity,
      unit: item.unit,
      lineTotal: item.line_total,
    })),
  };
}

/** Another photo of the same receipt is a different file, but it says the same thing. */
export async function hasPurchaseLike(
  householdId: string,
  { purchasedOn, total }: Pick<Receipt, "purchasedOn" | "total">,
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

/** Keeps the file privately. The same file again leads back to the receipt it already made. */
export async function addReceipt(
  householdId: string,
  upload: Uint8Array,
): Promise<ActionResult<{ receiptId: string; isNew: boolean }>> {
  const file = await prepareReceiptFile(upload);
  if (!file.ok) return file;
  const { type, bytes, contentHash } = file.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_receipt", {
    p_household_id: householdId,
    p_content_hash: contentHash,
    p_file_type: type,
    p_file_size: bytes.byteLength,
  });
  if (error) return failureFrom("receipts.add", error);

  const receipt = toReceipt(data);
  if (receipt.status !== "uploaded") return success({ receiptId: receipt.id, isNew: false });
  const stored = await storeReceiptFile(receipt.filePath, { bytes, type });
  if (!stored.ok) {
    // Without its file the row is no use to anyone.
    await supabase.rpc("delete_receipt", { p_receipt_id: receipt.id });
    return stored;
  }
  return success({ receiptId: receipt.id, isNew: true });
}

/** Reads the file and keeps what it says for someone to check. */
export async function readReceipt(
  household: Pick<Household, "id" | "timezone" | "locale">,
  receiptId: string,
): Promise<ActionResult> {
  const supabase = await createClient();
  const claim = await supabase.rpc("start_receipt_reading", { p_receipt_id: receiptId });
  if (claim.error) return failureFrom("receipts.start_reading", claim.error);

  const fail = async (reason: ReceiptFailure): Promise<ActionResult> => {
    const { error } = await supabase.rpc("fail_receipt_reading", {
      p_receipt_id: receiptId,
      p_reading_id: claim.data,
      p_reason: reason,
    });
    return error ? failureFrom("receipts.fail_reading", error) : success();
  };

  const receipt = await findReceipt(household.id, receiptId);
  const file = receipt && (await loadReceiptFile(receipt.filePath));
  if (!file) return fail("file_missing");

  let lines: TextLine[];
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const reader = textReader();
    lines = receipt.fileType === "application/pdf" ? await readPdf(bytes, reader) : await reader.read(bytes);
  } catch (error) {
    logError("receipts.read", error);
    // A PDF that can't be opened is locked or damaged, and trying again won't help.
    return fail(receipt.fileType === "application/pdf" ? "unreadable" : "reader_failed");
  }
  if (!lines.some(({ text }) => /\p{L}{3}/u.test(text))) return fail("unreadable");

  const { storeName, purchasedOn, discountTotal, taxes, total, items } = parseReceipt(lines, {
    today: todayIn(household.timezone),
    dateOrder: dateOrderFor(household.locale),
  });
  const { error } = await supabase.rpc("save_receipt_reading", {
    p_receipt_id: receiptId,
    p_reading_id: claim.data,
    p_store_name: storeName,
    p_purchased_on: purchasedOn,
    p_discount_total: discountTotal,
    p_taxes: taxes.map(({ label, amount }) => ({ label, amount })),
    p_total: total,
    p_items: items.map((item) => ({
      raw_text: item.rawText,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      line_total: item.lineTotal,
      is_uncertain: item.isUncertain,
      is_charge: item.isCharge,
    })),
  });
  if (error) {
    logError("receipts.save_reading", error);
    return fail("reader_failed");
  }
  return success();
}

/** Saves the purchase and puts the chosen lines in the inventory, all together or not at all. */
export async function confirmReceipt(
  household: Pick<Household, "id" | "timezone">,
  receiptId: string,
  { storeName, purchasedOn, discountTotal, taxes, total, lines }: ReceiptReview,
  { allowDuplicate }: { allowDuplicate: boolean },
): Promise<ActionResult> {
  if (purchasedOn > todayIn(household.timezone)) {
    return failure("invalid", { purchasedOn: "That day hasn't come yet." });
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_receipt", {
    p_receipt_id: receiptId,
    p_store_name: storeName,
    p_purchased_on: purchasedOn,
    p_discount_total: discountTotal,
    p_taxes: taxes.map(({ label, amount }) => ({ label, amount })),
    p_total: total,
    p_items: lines.map((line) => ({
      action: line.action,
      item_id: line.itemId ?? null,
      ...(line.action !== "ignore" && { name: line.name, line_total: line.lineTotal ?? null }),
      ...(line.action === "add" && {
        category_id: line.categoryId,
        quantity: line.quantity,
        unit: line.unit,
        location_id: line.locationId,
        date_type: line.dateType,
        use_by_date: line.useByDate ?? null,
      }),
    })),
    p_allow_duplicate: allowDuplicate,
  });
  return error ? failureFrom("receipts.confirm", error) : success();
}

/** The photo and what was read from it go. A purchase that was saved stays. */
export async function deleteReceipt(householdId: string, receiptId: string): Promise<ActionResult> {
  const receipt = await findReceipt(householdId, receiptId);
  if (!receipt) return failure("not_found");
  // The file first: without its receipt, nobody would be able to see or delete it.
  const deleted = await deleteReceiptFile(receipt.filePath);
  if (!deleted.ok) return deleted;
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_receipt", { p_receipt_id: receiptId });
  return error ? failureFrom("receipts.delete", error) : success();
}
