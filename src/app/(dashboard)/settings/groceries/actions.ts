"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { dateWarningsSchema, listNameSchema } from "@/lib/validation/inventory";
import { priceCitySchema } from "@/lib/validation/prices";
import { parseInput } from "@/lib/validation/parse";
import { requireUser } from "@/services/auth/session";
import * as settings from "@/services/inventory/grocery-settings-service";
import { setPriceCity } from "@/services/prices/price-service";

const listSchema = z.enum(["categories", "places"]);

export async function addListEntryAction(
  list: unknown,
  householdId: unknown,
  input: unknown,
): Promise<ActionResult> {
  return withName(list, householdId, input, settings.addListEntry);
}

export async function renameListEntryAction(
  list: unknown,
  entryId: unknown,
  input: unknown,
): Promise<ActionResult> {
  return withName(list, entryId, input, settings.renameListEntry);
}

export async function removeListEntryAction(list: unknown, entryId: unknown): Promise<ActionResult> {
  await requireUser();
  const from = parseInput(listSchema, list);
  if (!from.ok) return from;
  const id = parseInput(idSchema, entryId);
  if (!id.ok) return id;
  return refreshed(await settings.removeListEntry(from.data, id.data));
}

export async function updateDateWarningsAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(dateWarningsSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await settings.updateDateWarnings(id.data, parsed.data));
}

export async function setPriceCityAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(priceCitySchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await setPriceCity(id.data, parsed.data.city || null));
}

async function withName(
  list: unknown,
  target: unknown,
  input: unknown,
  apply: (list: settings.GroceryList, id: string, name: string) => Promise<ActionResult>,
): Promise<ActionResult> {
  await requireUser();
  const to = parseInput(listSchema, list);
  if (!to.ok) return to;
  const id = parseInput(idSchema, target);
  if (!id.ok) return id;
  const parsed = parseInput(listNameSchema, input);
  if (!parsed.ok) return parsed;
  const result = await apply(to.data, id.data, parsed.data.name);
  if (!result.ok && result.code === "name_taken") {
    return { ...result, fieldErrors: { name: "That name is already on the list." } };
  }
  return refreshed(result);
}

function refreshed(result: ActionResult): ActionResult {
  if (result.ok) refresh();
  return result;
}
