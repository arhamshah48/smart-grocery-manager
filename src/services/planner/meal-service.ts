import "server-only";
import { cache } from "react";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import { byWhenEaten, type PlannedMeal } from "@/lib/planner/types";
import { createClient } from "@/lib/supabase/server";
import type { MealDetails, NewMeal, UsedProduct } from "@/lib/validation/planner";

const COLUMNS = "id, planned_on, meal_type, recipe_id, title, servings, cooked_at";

interface Row {
  id: string;
  planned_on: string;
  meal_type: PlannedMeal["mealType"];
  recipe_id: string | null;
  title: string;
  servings: number;
  cooked_at: string | null;
}
const toMeal = (row: Row): PlannedMeal => ({
  id: row.id,
  day: row.planned_on,
  mealType: row.meal_type,
  recipeId: row.recipe_id,
  title: row.title,
  servings: row.servings,
  isCooked: row.cooked_at !== null,
});

/** From one day to another, both included, in the order they are eaten. */
export const listMeals = cache(
  async (householdId: string, from: string, to: string): Promise<PlannedMeal[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("meal_plans")
      .select(COLUMNS)
      .eq("household_id", householdId)
      .gte("planned_on", from)
      .lte("planned_on", to)
      .order("planned_on")
      .order("created_at")
      .limit(500);
    if (error) throw new LoadError("meal plan", error);
    return data.map(toMeal).sort(byWhenEaten);
  },
);

export async function findMeal(householdId: string, mealId: string): Promise<PlannedMeal | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_plans")
    .select(COLUMNS)
    .eq("household_id", householdId)
    .eq("id", mealId)
    .maybeSingle();
  if (error) throw new LoadError("meal", error);
  return data ? toMeal(data) : undefined;
}

/** How many people the household last planned for. */
export async function findUsualServings(householdId: string): Promise<number | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_plans")
    .select("servings")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new LoadError("meal plan", error);
  return data?.servings;
}

export async function addMeals(householdId: string, meals: NewMeal[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_meals", {
    p_household_id: householdId,
    p_meals: meals.map(({ id, details }) => ({
      id,
      planned_on: details.day,
      meal_type: details.mealType,
      recipe_id: details.recipeId,
      title: details.title,
      servings: details.servings,
    })),
  });
  return error ? failureFrom("planner.add", error) : success();
}

export async function updateMeal(mealId: string, meal: MealDetails): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_meal", {
    p_meal_id: mealId,
    p_planned_on: meal.day,
    p_meal_type: meal.mealType,
    p_servings: meal.servings,
    p_recipe_id: meal.recipeId ?? undefined,
    p_title: meal.title,
  });
  return error ? failureFrom("planner.update", error) : success();
}

export async function removeMeal(mealId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_meal", { p_meal_id: mealId });
  return error ? failureFrom("planner.remove", error) : success();
}

/** Takes what was used out of the kitchen and marks the meal, or does neither. */
export async function cookMeal(mealId: string, uses: UsedProduct[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cook_meal", {
    p_meal_id: mealId,
    p_uses: uses.map(({ productId, quantity, unit }) => ({
      product_id: productId,
      quantity,
      unit,
    })),
  });
  return error ? failureFrom("planner.cook", error) : success();
}

export async function undoCooking(mealId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_cooking", { p_meal_id: mealId });
  return error ? failureFrom("planner.undoCooking", error) : success();
}
