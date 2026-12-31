"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionResult, failure } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { receiptReviewSchema } from "@/lib/validation/purchases";
import { requireHousehold } from "@/services/households/household-service";
import * as receipts from "@/services/receipts/receipt-service";

// The IDs come from the browser. The database checks that the caller may use them.

export async function addReceiptAction(
  form: FormData,
): Promise<ActionResult<{ receiptId: string; isNew: boolean }>> {
  const { id } = await requireHousehold();
  const file = form.get("file");
  if (!(file instanceof File)) return failure("file_unreadable");
  return receipts.addReceipt(id, new Uint8Array(await file.arrayBuffer()));
}

export async function readReceiptAction(receiptId: unknown): Promise<ActionResult> {
  const household = await requireHousehold();
  const id = parseInput(idSchema, receiptId);
  if (!id.ok) return id;
  const result = await receipts.readReceipt(household, id.data);
  // Also when someone else got there first, because their answer may be ready.
  refresh();
  return result;
}

export async function confirmReceiptAction(
  receiptId: unknown,
  input: unknown,
  allowDuplicate: unknown,
): Promise<ActionResult> {
  const household = await requireHousehold();
  const id = parseInput(idSchema, receiptId);
  if (!id.ok) return id;
  const review = parseInput(receiptReviewSchema, input);
  if (!review.ok) return review;
  const result = await receipts.confirmReceipt(household, id.data, review.data, {
    allowDuplicate: allowDuplicate === true,
  });
  if (result.ok) refresh();
  return result;
}

export async function deleteReceiptAction(receiptId: unknown): Promise<ActionResult | void> {
  const household = await requireHousehold();
  const id = parseInput(idSchema, receiptId);
  if (!id.ok) return id;
  const result = await receipts.deleteReceipt(household.id, id.data);
  if (!result.ok) return result;
  redirect("/inventory/receipts");
}
