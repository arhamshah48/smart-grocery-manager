import type { MealType } from "@/constants/ingredients";

/** Something to eat on a day. Without a recipe it is only a name, such as "Leftovers". */
export interface PlannedMeal {
  id: string;
  day: string;
  mealType: MealType;
  recipeId: string | null;
  title: string;
  servings: number;
  isCooked: boolean;
}

/** In the order they are eaten, which is also the order of the planner's columns. */
export const MEAL_ORDER = ["breakfast", "lunch", "dinner", "snack"] as const satisfies readonly MealType[];

export const byWhenEaten = (a: PlannedMeal, b: PlannedMeal): number =>
  a.day.localeCompare(b.day) || MEAL_ORDER.indexOf(a.mealType) - MEAL_ORDER.indexOf(b.mealType);
