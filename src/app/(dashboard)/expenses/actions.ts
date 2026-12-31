"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { budgetSchema, purchaseSchema } from "@/lib/validation/purchases";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import * as purchases from "@/services/purchases/purchase-service";
import { setBudget } from "@/services/purchases/spending-service";

// The IDs come from the browser. The database checks that the caller may use them.

const targetSchema = z.object({ id: z.uuid(), requestId: z.uuid() });

export async function recordPurchaseAction(
  target: unknown,
  input: unknown,
  allowDuplicate: unknown,
): Promise<ActionResult<{ purchaseId: string }>> {
  const household = await requireHousehold();
  const to = parseInput(targetSchema, target);
  if (!to.ok) return to;
  const purchase = parseInput(purchaseSchema, input);
  if (!purchase.ok) return purchase;
  return purchases.recordPurchase(household, to.data, purchase.data, {
    allowDuplicate: allowDuplicate === true,
  });
}

export async function updatePurchaseAction(purchaseId: unknown, input: unknown): Promise<ActionResult> {
  const household = await requireHousehold();
  const id = parseInput(idSchema, purchaseId);
  if (!id.ok) return id;
  const purchase = parseInput(purchaseSchema, input);
  if (!purchase.ok) return purchase;
  return purchases.updatePurchase(household, id.data, purchase.data);
}

export async function deletePurchaseAction(purchaseId: unknown): Promise<ActionResult | void> {
  const [user, household] = await Promise.all([requireUser(), requireHousehold()]);
  const id = parseInput(idSchema, purchaseId);
  if (!id.ok) return id;
  const result = await purchases.deletePurchase(household, user.id, id.data);
  if (!result.ok) return result;
  redirect("/expenses");
}

export async function setBudgetAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const budget = parseInput(budgetSchema, input);
  if (!budget.ok) return budget;
  return refreshed(await setBudget(id.data, budget.data.amount));
}

export async function removeBudgetAction(householdId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  return id.ok ? refreshed(await setBudget(id.data)) : id;
}

function refreshed(result: ActionResult): ActionResult {
  if (result.ok) refresh();
  return result;
}
