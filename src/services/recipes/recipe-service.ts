import "server-only";
import { cache } from "react";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import { type RecipeMatch, indexStock, matchRecipe } from "@/lib/recipes/match";
import {
  type FoodRules,
  kitchenOf,
  NO_FOOD_RULES,
  type Recipe,
  type StockedItem,
  VESSELS,
} from "@/lib/recipes/types";
import { createClient } from "@/lib/supabase/server";
import { ALLERGENS, DIETS, type Kitchen as KitchenKind } from "@/constants/ingredients";
import type { FoodRulesInput, NewRecipe } from "@/lib/validation/recipes";

const COLUMNS = `id, title, summary, cuisine, meal_types, difficulty, prep_minutes, cook_minutes, servings,
  vessel, steps, source,
  ingredients:recipe_ingredients (
    position, name, quantity, unit, other_quantity, other_unit, preparation, is_optional
  )` as const;

async function selectRecipes(filter: { householdId: string } | { householdId: string; id: string }) {
  const supabase = await createClient();
  // Someone in two households only sees the recipes of the one that is open.
  let query = supabase
    .from("recipes")
    .select(COLUMNS)
    .or(`household_id.is.null,household_id.eq.${filter.householdId}`);
  if ("id" in filter) query = query.eq("id", filter.id);
  const { data, error } = await query
    .order("title")
    .order("position", { referencedTable: "recipe_ingredients" })
    .limit(500);
  if (error) throw new LoadError("recipes", error);
  return data.map((row): Recipe => ({
    id: row.id,
    title: row.title,
    summary: row.summary,
    cuisine: row.cuisine,
    mealTypes: row.meal_types,
    difficulty: row.difficulty,
    prepMinutes: row.prep_minutes,
    cookMinutes: row.cook_minutes,
    servings: row.servings,
    vessel: VESSELS.find((vessel) => vessel === row.vessel) ?? "bowl",
    steps: row.steps,
    source: row.source,
    ingredients: row.ingredients.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      otherQuantity: item.other_quantity,
      otherUnit: item.other_unit,
      preparation: item.preparation,
      isOptional: item.is_optional,
    })),
  }));
}

/** Everything in the kitchen, and how close it is to its date. */
export async function listKitchen(householdId: string): Promise<StockedItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("product_id, product_name, quantity, unit, freshness, days_left")
    .eq("household_id", householdId)
    .order("use_by_date", { nullsFirst: false })
    .order("id")
    .limit(1000);
  if (error) throw new LoadError("groceries for recipes", error);
  return data.map((row) => ({
    productId: row.product_id,
    name: row.product_name,
    quantity: row.quantity,
    unit: row.unit,
    freshness: row.freshness ?? "undated",
    daysLeft: row.days_left,
  }));
}

const known = <K extends string>(record: Record<K, unknown>, keys: string[]) =>
  keys.filter((key): key is K => Object.hasOwn(record, key));

/** The IDs of the recipes the household marked. */
export const listFavourites = cache(async (householdId: string): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("favourite_recipes")
    .select("recipe_id")
    .eq("household_id", householdId);
  if (error) throw new LoadError("favourite recipes", error);
  return new Set(data.map((row) => row.recipe_id));
});

export async function setFavourite(
  householdId: string,
  recipeId: string,
  isFavourite: boolean,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_favourite_recipe", {
    p_household_id: householdId,
    p_recipe_id: recipeId,
    p_is_favourite: isFavourite,
  });
  return error ? failureFrom("recipes.favourite", error) : success();
}

/** Nothing until someone has filled them in. */
export const getFoodRules = cache(async (householdId: string): Promise<FoodRules | undefined> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_rules")
    .select("diets, allergies, avoided, disliked, cuisines, staples, notes")
    .eq("household_id", householdId)
    .maybeSingle();
  if (error) throw new LoadError("food rules", error);
  if (!data) return undefined;
  const allergies = known(ALLERGENS, data.allergies);
  const diets = known(DIETS, data.diets);
  // A limit this version doesn't understand can't be kept to. Better no recipes than wrong ones.
  if (allergies.length < data.allergies.length || diets.length < data.diets.length) {
    throw new LoadError("food rules", { code: "unknown_food_rule" });
  }
  return { ...data, allergies, diets };
});

export interface Kitchen {
  matches: RecipeMatch[];
  rules: FoodRules;
  /** Nothing until someone has chosen. Recipes wait for that. */
  kind: KitchenKind | undefined;
  stock: StockedItem[];
}

/** Holds every recipe against what is in the kitchen and what the household eats. */
export const matchKitchen = cache(async (householdId: string): Promise<Kitchen> => {
  const [recipes, stock, saved] = await Promise.all([
    selectRecipes({ householdId }),
    listKitchen(householdId),
    getFoodRules(householdId),
  ]);
  const rules = saved ?? NO_FOOD_RULES;
  const index = indexStock(stock);
  return {
    matches: recipes.map((recipe) => matchRecipe(recipe, index, rules)),
    rules,
    kind: kitchenOf(rules),
    stock,
  };
});

export async function findRecipeMatch(
  householdId: string,
  recipeId: string,
  servings?: number,
): Promise<RecipeMatch | undefined> {
  const [[recipe], stock, rules] = await Promise.all([
    selectRecipes({ householdId, id: recipeId }),
    listKitchen(householdId),
    getFoodRules(householdId),
  ]);
  return recipe && matchRecipe(recipe, indexStock(stock), rules ?? NO_FOOD_RULES, servings);
}

export async function saveFoodRules(householdId: string, rules: FoodRulesInput): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_food_rules", {
    p_household_id: householdId,
    p_diets: [rules.kitchen, ...rules.diets],
    p_allergies: rules.allergies,
    p_avoided: rules.avoided,
    p_disliked: rules.disliked,
    p_cuisines: rules.cuisines,
    p_staples: rules.staples,
    p_notes: rules.notes,
  });
  return error ? failureFrom("recipes.saveRules", error) : success();
}

export async function chooseKitchen(householdId: string, kind: KitchenKind): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("choose_kitchen", {
    p_household_id: householdId,
    p_kitchen: kind,
    p_staples: NO_FOOD_RULES.staples,
  });
  return error ? failureFrom("recipes.chooseKitchen", error) : success();
}

export async function saveRecipe(householdId: string, id: string, recipe: NewRecipe): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_recipe", {
    p_household_id: householdId,
    p_recipe_id: id,
    p_recipe: {
      title: recipe.title,
      summary: recipe.summary,
      cuisine: recipe.cuisine,
      meal_types: recipe.mealTypes,
      difficulty: recipe.difficulty,
      prep_minutes: recipe.prepMinutes,
      cook_minutes: recipe.cookMinutes,
      servings: recipe.servings,
      vessel: recipe.vessel,
      steps: recipe.steps,
      ingredients: recipe.ingredients.map(({ name, quantity, unit, preparation, isOptional }) => ({
        name,
        quantity,
        unit,
        preparation,
        is_optional: isOptional,
      })),
    },
  });
  return error ? failureFrom("recipes.save", error) : success();
}

export async function deleteRecipe(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_recipe", { p_recipe_id: id });
  return error ? failureFrom("recipes.delete", error) : success();
}
