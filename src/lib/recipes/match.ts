import { factsOf, type IngredientKey, isIngredientKey, labelOf } from "@/constants/ingredients";
import { type Amount, convert, scale, surelyCovers } from "./amounts";
import { identify, wordsIn } from "./identify";
import { checkRules, findDisliked, type RuleCheck } from "./rules";
import type { FoodRules, Recipe, RecipeIngredient, StockedItem } from "./types";

export type Availability =
  /** There is enough. */
  | "have"
  /** One of the basics the household said it always has. */
  | "staple"
  /** It is there, but whether it is enough can't be worked out. The person has to look. */
  | "check"
  /** There is some, and not enough. */
  | "short"
  | "missing";

export interface MatchedIngredient extends RecipeIngredient {
  availability: Availability;
  /** What the kitchen has of it. */
  stock: StockedItem[];
  /** How much more it takes, when that can be worked out. */
  missing?: Amount;
  /** What could stand in, and is in the kitchen. */
  swap?: { name: string; note: string };
}

export interface RecipeMatch {
  recipe: Recipe;
  servings: number;
  ingredients: MatchedIngredient[];
  /** Of the ingredients it can't do without, how many are there, from 0 to 100. */
  percentage: number;
  /** Required ingredients that have to be bought. */
  toBuy: MatchedIngredient[];
  toCheck: MatchedIngredient[];
  /** What it uses that is near its date, soonest first. */
  usesSoon: StockedItem[];
  rules: RuleCheck;
  disliked: string[];
}

const NEAR: StockedItem["freshness"][] = ["past_best_before", "today", "urgent", "soon"];

/** The kitchen, indexed by what things are. Anything past its expiry date isn't offered. */
export function indexStock(stock: readonly StockedItem[]) {
  const items = stock
    .filter(({ freshness, quantity }) => freshness !== "expired" && quantity > 0)
    .map((item) => ({ item, key: identify(item.name)?.key, phrase: wordsIn(item.name).join(" ") }));
  return {
    find(name: string): StockedItem[] {
      const key = identify(name)?.key;
      const phrase = wordsIn(name).join(" ");
      return items.filter((one) => (key ? one.key === key : one.phrase === phrase)).map(({ item }) => item);
    },
  };
}
export type StockIndex = ReturnType<typeof indexStock>;

function amountsOf({ quantity, unit, otherQuantity, otherUnit }: RecipeIngredient): Amount[] {
  return [
    ...(quantity !== null && unit ? [{ quantity, unit }] : []),
    ...(otherQuantity !== null && otherUnit ? [{ quantity: otherQuantity, unit: otherUnit }] : []),
  ];
}

/** Compares an amount with the stock, and says "check" rather than guess. */
function weigh(needed: Amount[], stock: StockedItem[]): { availability: Availability; missing?: Amount } {
  if (stock.length === 0) return { availability: "missing", missing: needed[0] };
  if (needed.length === 0) return { availability: "have" };

  // Stock can be in several units at once: a bag of 2 lb and three loose ones.
  let bestShort: Amount | undefined;
  for (const amount of needed) {
    let total = 0;
    let isComplete = true;
    for (const item of stock) {
      const converted = convert(item, amount.unit);
      if (converted === undefined) isComplete = false;
      else total += converted;
    }
    // A thousandth is what rounding between units can cost.
    if (total >= amount.quantity * 0.999) return { availability: "have" };
    if (isComplete) bestShort ??= { quantity: amount.quantity - total, unit: amount.unit };
    if (stock.some((item) => surelyCovers(item, amount))) return { availability: "have" };
  }
  return bestShort ? { availability: "short", missing: bestShort } : { availability: "check" };
}

export function matchIngredient(
  ingredient: RecipeIngredient,
  stock: StockIndex,
  rules: Pick<FoodRules, "diets" | "allergies" | "avoided" | "staples">,
): MatchedIngredient {
  const found = stock.find(ingredient.name);
  const key = identify(ingredient.name)?.key;
  const result = weigh(amountsOf(ingredient), found);
  if (key && rules.staples.includes(key) && result.availability !== "have") {
    return { ...ingredient, stock: found, availability: "staple" };
  }
  const isLacking = result.availability === "missing" || result.availability === "short";
  return {
    ...ingredient,
    ...result,
    stock: found,
    ...(isLacking && key ? { swap: findSwaps(key, stock, rules).find(({ inKitchen }) => inKitchen) } : {}),
  };
}

export interface Swap {
  name: string;
  note: string;
  inKitchen: boolean;
}

/** What can stand in for an ingredient. Nothing that breaks the household's own rules is offered. */
export function findSwaps(
  key: IngredientKey,
  stock: StockIndex,
  rules: Pick<FoodRules, "diets" | "allergies" | "avoided" | "staples">,
): Swap[] {
  return (factsOf(key).swaps ?? []).flatMap(({ use, note }) => {
    if (!isIngredientKey(use)) return [];
    const name = labelOf(use);
    if (checkRules([{ name }], rules).conflicts.length > 0) return [];
    const inKitchen = stock.find(name).length > 0 || rules.staples.includes(use);
    return [{ name, note, inKitchen }];
  });
}

export function matchRecipe(
  recipe: Recipe,
  stock: StockIndex,
  rules: FoodRules,
  servings = recipe.servings,
): RecipeMatch {
  const by = servings / recipe.servings;
  const ingredients = recipe.ingredients.map((ingredient) =>
    matchIngredient(
      {
        ...ingredient,
        quantity: ingredient.quantity === null ? null : scale(ingredient.quantity, by),
        otherQuantity: ingredient.otherQuantity === null ? null : scale(ingredient.otherQuantity, by),
      },
      stock,
      rules,
    ),
  );
  const required = ingredients.filter(({ isOptional }) => !isOptional);
  const toBuy = required.filter(({ availability }) => availability === "missing" || availability === "short");
  const usesSoon = ingredients
    .flatMap(({ stock: items }) => items)
    .filter(({ freshness }) => NEAR.includes(freshness))
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  return {
    recipe,
    servings,
    ingredients,
    percentage: Math.round((100 * (required.length - toBuy.length)) / Math.max(required.length, 1)),
    toBuy,
    toCheck: required.filter(({ availability }) => availability === "check"),
    usesSoon: [...new Map(usesSoon.map((item) => [item.productId, item])).values()],
    rules: checkRules(recipe.ingredients, rules),
    disliked: findDisliked(recipe.ingredients, rules.disliked),
  };
}

export const RECIPE_GROUPS = {
  now: "Make now",
  almost: "Almost there",
  soon: "Use soon",
  new: "Something new",
} as const;
export type RecipeGroup = keyof typeof RECIPE_GROUPS;

const FEW = 3;

/** Sorts recipes into the four groups. One that conflicts with a rule is in none of them. */
export function groupRecipes(
  matches: readonly RecipeMatch[],
  cuisines: readonly string[],
): Record<RecipeGroup, RecipeMatch[]> & { leftOut: number } {
  const allowed = matches.filter(({ rules }) => rules.conflicts.length === 0);
  const likes = (match: RecipeMatch) =>
    (cuisines.includes(match.recipe.cuisine) ? 1 : 0) - 2 * match.disliked.length;
  /** Fewest things to buy, then what people like, then what uses food up. */
  const byEase = (a: RecipeMatch, b: RecipeMatch) =>
    a.toBuy.length - b.toBuy.length ||
    likes(b) - likes(a) ||
    b.usesSoon.length - a.usesSoon.length ||
    a.toCheck.length - b.toCheck.length ||
    a.recipe.title.localeCompare(b.recipe.title);

  const now = allowed.filter(({ toBuy }) => toBuy.length === 0).sort(byEase);
  const almost = allowed.filter(isAlmost).sort(byEase);
  const near = new Set([...now, ...almost]);
  return {
    now,
    almost,
    soon: allowed
      .filter(({ usesSoon, toBuy }) => usesSoon.length > 0 && toBuy.length <= FEW)
      .sort(
        (a, b) =>
          (a.usesSoon[0]!.daysLeft ?? 0) - (b.usesSoon[0]!.daysLeft ?? 0) ||
          b.usesSoon.length - a.usesSoon.length ||
          byEase(a, b),
      ),
    new: allowed
      .filter((match) => !near.has(match))
      .sort((a, b) => likes(b) - likes(a) || b.percentage - a.percentage || byEase(a, b)),
    leftOut: matches.length - allowed.length,
  };
}

/** One to three things short, and most of it is there already. */
function isAlmost({ toBuy, percentage }: RecipeMatch): boolean {
  return toBuy.length > 0 && toBuy.length <= FEW && percentage >= 50;
}

export const totalMinutes = ({ prepMinutes, cookMinutes }: Recipe): number => prepMinutes + cookMinutes;
