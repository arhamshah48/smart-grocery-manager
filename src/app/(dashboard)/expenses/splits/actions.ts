"use server";

import { redirect } from "next/navigation";
import { type ActionResult, failure } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { splitSchema } from "@/lib/validation/splits";
import { requireHousehold } from "@/services/households/household-service";
import * as splits from "@/services/splits/split-service";

// The IDs come from the browser. The database checks that the caller may use them.

export async function readBillAction(form: FormData): Promise<ActionResult<splits.BillReading>> {
  const household = await requireHousehold();
  const file = form.get("file");
  if (!(file instanceof File)) return failure("file_unreadable");
  return splits.readBill(household, new Uint8Array(await file.arrayBuffer()));
}

export async function createSplitAction(requestId: unknown, input: unknown): Promise<ActionResult | void> {
  const household = await requireHousehold();
  const request = parseInput(idSchema, requestId);
  if (!request.ok) return request;
  const split = parseInput(splitSchema, input);
  if (!split.ok) return split;
  const result = await splits.createSplit(household, request.data, split.data);
  if (!result.ok) return result;
  redirect(`/expenses/splits/${result.data.splitId}`);
}

export async function deleteSplitAction(splitId: unknown): Promise<ActionResult | void> {
  await requireHousehold();
  const id = parseInput(idSchema, splitId);
  if (!id.ok) return id;
  const result = await splits.deleteSplit(id.data);
  if (!result.ok) return result;
  redirect("/expenses/splits");
}
