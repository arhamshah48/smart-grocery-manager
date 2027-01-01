"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { chatSchema, newRecipeSchema } from "@/lib/validation/recipes";
import { type Answer, askAssistant } from "@/services/assistant/assistant-service";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import * as recipes from "@/services/recipes/recipe-service";

export async function askAction(conversation: unknown): Promise<ActionResult<Answer>> {
  await requireUser();
  const parsed = parseInput(chatSchema, conversation);
  if (!parsed.ok) return parsed;
  return askAssistant(await requireHousehold(), parsed.data);
}

export async function saveRecipeAction(
  householdId: unknown,
  recipeId: unknown,
  input: unknown,
): Promise<ActionResult> {
  await requireUser();
  const household = parseInput(idSchema, householdId);
  if (!household.ok) return household;
  const id = parseInput(idSchema, recipeId);
  if (!id.ok) return id;
  const parsed = parseInput(newRecipeSchema, input);
  if (!parsed.ok) return parsed;
  const result = await recipes.saveRecipe(household.data, id.data, parsed.data);
  if (result.ok) refresh();
  return result;
}

export async function setFavouriteAction(
  householdId: unknown,
  recipeId: unknown,
  isFavourite: unknown,
): Promise<ActionResult> {
  await requireUser();
  const household = parseInput(idSchema, householdId);
  if (!household.ok) return household;
  const id = parseInput(idSchema, recipeId);
  if (!id.ok) return id;
  const result = await recipes.setFavourite(household.data, id.data, isFavourite === true);
  if (result.ok) refresh();
  return result;
}

export async function deleteRecipeAction(recipeId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, recipeId);
  if (!id.ok) return id;
  const result = await recipes.deleteRecipe(id.data);
  if (!result.ok) return result;
  redirect("/kitchen-assistant");
}
