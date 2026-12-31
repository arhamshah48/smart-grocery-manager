"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { dateWarningsSchema, listNameSchema } from "@/lib/validation/inventory";
import { parseInput } from "@/lib/validation/parse";
import { requireUser } from "@/services/auth/session";
import * as settings from "@/services/inventory/grocery-settings-service";

const targetSchema = z.object({ list: z.enum(["categories", "places"]), id: z.uuid() });

/** `target.id` is the household here, and the entry in the two actions below. */
export async function addListEntryAction(target: unknown, input: unknown): Promise<ActionResult> {
  return withName(target, input, settings.addListEntry);
}

export async function renameListEntryAction(target: unknown, input: unknown): Promise<ActionResult> {
  return withName(target, input, settings.renameListEntry);
}

export async function removeListEntryAction(target: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = parseInput(targetSchema, target);
  if (!parsed.ok) return parsed;
  return refreshed(await settings.removeListEntry(parsed.data.list, parsed.data.id));
}

export async function updateDateWarningsAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(dateWarningsSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await settings.updateDateWarnings(id.data, parsed.data));
}

async function withName(
  target: unknown,
  input: unknown,
  apply: (list: settings.GroceryList, id: string, name: string) => Promise<ActionResult>,
): Promise<ActionResult> {
  await requireUser();
  const to = parseInput(targetSchema, target);
  if (!to.ok) return to;
  const parsed = parseInput(listNameSchema, input);
  if (!parsed.ok) return parsed;
  const result = await apply(to.data.list, to.data.id, parsed.data.name);
  if (!result.ok && result.code === "name_taken") {
    return { ...result, fieldErrors: { name: "That name is already on the list." } };
  }
  return refreshed(result);
}

function refreshed(result: ActionResult): ActionResult {
  if (result.ok) refresh();
  return result;
}
