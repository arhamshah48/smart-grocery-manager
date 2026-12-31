"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import {
  addGroceriesSchema,
  amountSchema,
  barcodeLookupSchema,
  batchDetailsSchema,
  discardSchema,
  moveSchema,
  productSchema,
  requestSchema,
} from "@/lib/validation/inventory";
import { parseInput } from "@/lib/validation/parse";
import { requireUser } from "@/services/auth/session";
import { type BarcodeAnswer, lookUpBarcode } from "@/services/barcodes/barcode-service";
import { requireHousehold } from "@/services/households/household-service";
import * as changes from "@/services/inventory/inventory-changes";

// The IDs come from the browser. The database checks that the caller may use them.

type Changed = ActionResult<{ movementId: string }>;
type BatchRequest = z.output<typeof requestSchema>;

/** The steps every change to an amount shares. */
async function change<T extends z.ZodType>(
  request: unknown,
  schema: T,
  input: unknown,
  apply: (request: BatchRequest, values: z.output<T>) => Promise<Changed>,
): Promise<Changed> {
  await requireUser();
  const target = parseInput(requestSchema, request);
  if (!target.ok) return target;
  const values = parseInput(schema, input);
  if (!values.ok) return values;
  return refreshed(await apply(target.data, values.data));
}

export async function addGroceriesAction(request: unknown, input: unknown): Promise<Changed> {
  return change(request, addGroceriesSchema, input, changes.addGroceries);
}

export async function lookUpBarcodeAction(input: unknown): Promise<ActionResult<BarcodeAnswer>> {
  const household = await requireHousehold();
  const parsed = parseInput(barcodeLookupSchema, input);
  if (!parsed.ok) return parsed;
  return lookUpBarcode(household, parsed.data.barcode);
}

export async function consumeAction(request: unknown, input: unknown): Promise<Changed> {
  return change(request, amountSchema, input, changes.consumeBatch);
}

export async function discardAction(request: unknown, input: unknown): Promise<Changed> {
  return change(request, discardSchema, input, changes.discardBatch);
}

export async function correctAction(request: unknown, input: unknown): Promise<Changed> {
  return change(request, amountSchema, input, changes.correctBatch);
}

export async function moveAction(request: unknown, input: unknown): Promise<Changed> {
  return change(request, moveSchema, input, changes.moveBatch);
}

export async function removeBatchAction(request: unknown): Promise<Changed> {
  await requireUser();
  const target = parseInput(requestSchema, request);
  if (!target.ok) return target;
  return refreshed(await changes.removeBatch(target.data));
}

export async function undoAction(request: unknown): Promise<Changed> {
  await requireUser();
  const target = parseInput(requestSchema, request);
  if (!target.ok) return target;
  return refreshed(await changes.undoMovement(target.data));
}

export async function updateBatchAction(batchId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, batchId);
  if (!id.ok) return id;
  const parsed = parseInput(batchDetailsSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await changes.updateBatch(id.data, parsed.data));
}

export async function updateProductAction(productId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, productId);
  if (!id.ok) return id;
  const parsed = parseInput(productSchema, input);
  if (!parsed.ok) return parsed;
  const result = await changes.updateProduct(id.data, parsed.data);
  if (!result.ok && result.code === "name_taken") {
    return { ...result, fieldErrors: { name: "Another product already has that name." } };
  }
  return refreshed(result);
}

export async function removeProductAction(productId: unknown): Promise<ActionResult | void> {
  await requireUser();
  const id = parseInput(idSchema, productId);
  if (!id.ok) return id;
  const result = await changes.removeProduct(id.data);
  if (!result.ok) return result;
  redirect("/inventory");
}

/** Shows the change on the page the person is looking at. */
function refreshed<T>(result: ActionResult<T>): ActionResult<T> {
  if (result.ok) refresh();
  return result;
}
