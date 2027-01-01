"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { priceAlertSchema } from "@/lib/validation/prices";
import { requireUser } from "@/services/auth/session";
import { addPriceAlert, removePriceAlert } from "@/services/prices/price-alert-service";

/** Saves it without a price. Looking one up can take seconds, so the browser asks for that next. */
export async function addPriceAlertAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(priceAlertSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await addPriceAlert(id.data, parsed.data.name));
}

export async function removePriceAlertAction(alertId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, alertId);
  return id.ok ? refreshed(await removePriceAlert(id.data)) : id;
}

function refreshed(result: ActionResult): ActionResult {
  if (result.ok) refresh();
  return result;
}
