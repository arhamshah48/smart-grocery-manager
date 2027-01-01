"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { cookSchema, mealSchema, newMealsSchema, suggestSchema } from "@/lib/validation/planner";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import * as meals from "@/services/planner/meal-service";
import { type SuggestedMeal, suggestMeals } from "@/services/planner/suggestion-service";

/** Only works suggestions out. The person adds the ones they want. */
export async function suggestMealsAction(input: unknown): Promise<ActionResult<SuggestedMeal[]>> {
  await requireUser();
  const parsed = parseInput(suggestSchema, input);
  if (!parsed.ok) return parsed;
  return suggestMeals(await requireHousehold(), parsed.data);
}

export async function addMealsAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const household = parseInput(idSchema, householdId);
  if (!household.ok) return household;
  const parsed = parseInput(newMealsSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await meals.addMeals(household.data, parsed.data));
}

export async function updateMealAction(mealId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, mealId);
  if (!id.ok) return id;
  const parsed = parseInput(mealSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await meals.updateMeal(id.data, parsed.data));
}

export async function removeMealAction(mealId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, mealId);
  if (!id.ok) return id;
  return refreshed(await meals.removeMeal(id.data));
}

export async function cookMealAction(mealId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, mealId);
  if (!id.ok) return id;
  const parsed = parseInput(cookSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await meals.cookMeal(id.data, parsed.data.uses));
}

export async function undoCookingAction(mealId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, mealId);
  if (!id.ok) return id;
  return refreshed(await meals.undoCooking(id.data));
}

function refreshed(result: ActionResult): ActionResult {
  if (result.ok) refresh();
  return result;
}
