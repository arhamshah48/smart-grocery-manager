import type { MealType } from "@/constants/ingredients";
import { indexStock, matchRecipe, type RecipeMatch } from "@/lib/recipes/match";
import type { FoodRules, Recipe, StockedItem } from "@/lib/recipes/types";
import { takeOut, workOutNeeds } from "./kitchen";
import type { PlannedMeal } from "./types";

export interface Slot {
  day: string;
  mealType: MealType;
}

interface Kitchen {
  recipes: readonly Recipe[];
  stock: readonly StockedItem[];
  rules: FoodRules;
  /** IDs of the recipes the household marked. */
  favourites: ReadonlySet<string>;
}

/**
 * Picks a recipe for each empty slot, in order, each from what the earlier ones leave. It uses
 * ordinary rules, so the same kitchen always gives the same week, and no recipe that conflicts
 * with the household's food rules can be in it. Nothing is repeated.
 */
export function suggestWeek(
  slots: readonly Slot[],
  servings: number,
  planned: readonly PlannedMeal[],
  { recipes, stock, rules, favourites }: Kitchen,
): (Slot & { recipeId: string })[] {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const used = new Set(planned.map(({ recipeId }) => recipeId));
  // What is planned already comes first, so a suggestion doesn't take its ingredients.
  let { left } = workOutNeeds(planned, byId, stock, rules);

  let lastCuisine: string | undefined;
  return slots.flatMap((slot) => {
    const index = indexStock(left);
    const [best] = recipes
      .filter(({ id, mealTypes }) => !used.has(id) && mealTypes.includes(slot.mealType))
      .map((recipe) => matchRecipe(recipe, index, rules, servings))
      .filter((match) => match.rules.conflicts.length === 0)
      .map((match) => ({ match, score: scoreOf(match, favourites, rules, lastCuisine) }))
      .sort((a, b) => b.score - a.score || a.match.recipe.title.localeCompare(b.match.recipe.title));
    if (!best) return [];
    const { recipe } = best.match;
    used.add(recipe.id);
    lastCuisine = recipe.cuisine;
    left = takeOut(left, best.match);
    return [{ ...slot, recipeId: recipe.id }];
  });
}

/** Food near its date counts most, then how little has to be bought, then what people like. */
function scoreOf(
  { recipe, usesSoon, toBuy, toCheck, rules, disliked }: RecipeMatch,
  favourites: ReadonlySet<string>,
  { cuisines }: FoodRules,
  lastCuisine: string | undefined,
): number {
  return (
    4 * Math.min(usesSoon.length, 3) -
    3 * toBuy.length -
    toCheck.length +
    (favourites.has(recipe.id) ? 4 : 0) +
    (cuisines.includes(recipe.cuisine) ? 2 : 0) -
    8 * disliked.length -
    rules.unsure.length -
    (recipe.cuisine === lastCuisine ? 2 : 0)
  );
}
