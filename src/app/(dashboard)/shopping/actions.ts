"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { listNameSchema } from "@/lib/validation/inventory";
import { parseInput } from "@/lib/validation/parse";
import { putAwaySchema } from "@/lib/validation/purchases";
import { newShoppingItemsSchema, shoppingItemSchema } from "@/lib/validation/shopping";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import * as shopping from "@/services/shopping/shopping-service";

// The IDs come from the browser. The database checks that the caller may use them.

export async function createShoppingListAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  return withName(householdId, input, shopping.createShoppingList);
}

export async function renameShoppingListAction(listId: unknown, input: unknown): Promise<ActionResult> {
  return withName(listId, input, shopping.renameShoppingList);
}

export async function removeShoppingListAction(listId: unknown): Promise<ActionResult> {
  return withId(listId, shopping.removeShoppingList);
}

export async function addShoppingItemsAction(
  listId: unknown,
  input: unknown,
): Promise<ActionResult<{ added: number }>> {
  await requireUser();
  const id = parseInput(idSchema, listId);
  if (!id.ok) return id;
  const items = parseInput(newShoppingItemsSchema, input);
  if (!items.ok) return items;
  return refreshed(await shopping.addShoppingItems(id.data, items.data));
}

export async function updateShoppingItemAction(itemId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, itemId);
  if (!id.ok) return id;
  const parsed = parseInput(shoppingItemSchema, input);
  if (!parsed.ok) return parsed;
  const result = await shopping.updateShoppingItem(id.data, parsed.data);
  if (!result.ok && result.code === "name_taken") {
    return { ...result, fieldErrors: { name: "That's already on this list." } };
  }
  return refreshed(result);
}

export async function setShoppingItemBoughtAction(itemId: unknown, isBought: unknown): Promise<ActionResult> {
  return withId(itemId, (id) => shopping.setShoppingItemBought(id, isBought === true));
}

export async function removeShoppingItemAction(itemId: unknown): Promise<ActionResult> {
  return withId(itemId, shopping.removeShoppingItem);
}

const tripSchema = z.object({ listId: z.uuid(), requestId: z.uuid() });

export async function finishShoppingAction(
  trip: unknown,
  input: unknown,
  allowDuplicate: unknown,
): Promise<ActionResult> {
  const household = await requireHousehold();
  const to = parseInput(tripSchema, trip);
  if (!to.ok) return to;
  const parsed = parseInput(putAwaySchema, input);
  if (!parsed.ok) return parsed;
  // The page that opens next loads its own data, so there is nothing to refresh here.
  return shopping.finishShopping(household, to.data, parsed.data, {
    allowDuplicate: allowDuplicate === true,
  });
}

async function withId(target: unknown, apply: (id: string) => Promise<ActionResult>): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, target);
  return id.ok ? refreshed(await apply(id.data)) : id;
}

async function withName(
  target: unknown,
  input: unknown,
  apply: (id: string, name: string) => Promise<ActionResult>,
): Promise<ActionResult> {
  const parsed = parseInput(listNameSchema, input);
  if (!parsed.ok) return parsed;
  const result = await withId(target, (id) => apply(id, parsed.data.name));
  if (!result.ok && result.code === "name_taken") {
    return { ...result, fieldErrors: { name: "You already have a list with that name." } };
  }
  return result;
}

function refreshed<T>(result: ActionResult<T>): ActionResult<T> {
  if (result.ok) refresh();
  return result;
}
