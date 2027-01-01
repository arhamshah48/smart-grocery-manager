import { type Amount, convert, toShoppingAmount } from "@/lib/recipes/amounts";
import { identify, wordsIn } from "@/lib/recipes/identify";
import { indexStock, type MatchedIngredient, matchRecipe, type RecipeMatch } from "@/lib/recipes/match";
import type { FoodRules, Recipe, StockedItem } from "@/lib/recipes/types";
import { byWhenEaten, type PlannedMeal } from "./types";

/** The amounts a recipe gives for an ingredient: 300 g, and sometimes 2 items as well. */
const amountsOf = ({ quantity, unit, otherQuantity, otherUnit }: MatchedIngredient): Amount[] => [
  ...(quantity !== null && unit ? [{ quantity, unit }] : []),
  ...(otherQuantity !== null && otherUnit ? [{ quantity: otherQuantity, unit: otherUnit }] : []),
];

/** The first of an ingredient's amounts that can be measured the way the kitchen measures it. */
function measurable(ingredient: MatchedIngredient): Amount | undefined {
  return amountsOf(ingredient).find(({ unit }) =>
    ingredient.stock.some((item) => convert({ quantity: 1, unit }, item.unit) !== undefined),
  );
}

/** What is left in the kitchen once a dish is made. Whatever can't be measured stays as it was. */
export function takeOut(stock: readonly StockedItem[], match: RecipeMatch): StockedItem[] {
  const left = new Map(stock.map((item) => [item, item.quantity]));
  for (const ingredient of match.ingredients) {
    const amount = measurable(ingredient);
    if (!amount) continue;
    let needed = amount.quantity;
    for (const item of ingredient.stock) {
      const has = convert({ quantity: left.get(item) ?? 0, unit: item.unit }, amount.unit);
      if (has === undefined || has <= 0) continue;
      const used = Math.min(has, needed);
      left.set(item, convert({ quantity: has - used, unit: amount.unit }, item.unit)!);
      needed -= used;
      if (needed <= 0) break;
    }
  }
  return stock.map((item) => ({ ...item, quantity: left.get(item)! })).filter(({ quantity }) => quantity > 0);
}

export interface PlannedNeed {
  name: string;
  /** Empty when the meals measure it in ways that can't be added up. */
  amount: {
    quantity: number;
    unit: NonNullable<ReturnType<typeof toShoppingAmount>>["unit"];
  } | null;
  /** The dishes it is for. */
  meals: string[];
}

export interface PlanNeeds {
  /** The match of each meal that has a recipe, against what the meals before it leave. */
  matches: Map<string, RecipeMatch>;
  toBuy: PlannedNeed[];
  toCheck: PlannedNeed[];
  /** What the kitchen holds once all of them are cooked. */
  left: StockedItem[];
}

/**
 * Goes through the meals still to be cooked, in the order they are eaten. Two dinners can't
 * both use the same 300 g of spinach, so each one only gets what the earlier ones leave.
 */
export function workOutNeeds(
  meals: readonly PlannedMeal[],
  recipes: ReadonlyMap<string, Recipe>,
  stock: readonly StockedItem[],
  rules: FoodRules,
): PlanNeeds {
  let left = [...stock];
  const matches = new Map<string, RecipeMatch>();
  const toBuy = new Map<string, Gathered>();
  const toCheck = new Map<string, Gathered>();
  for (const meal of meals.filter(({ isCooked }) => !isCooked).sort(byWhenEaten)) {
    const recipe = meal.recipeId && recipes.get(meal.recipeId);
    if (!recipe) continue;
    const match = matchRecipe(recipe, indexStock(left), rules, meal.servings);
    matches.set(meal.id, match);
    for (const ingredient of match.toBuy) gather(toBuy, ingredient.name, ingredient.missing, meal.title);
    for (const { name } of match.toCheck) gather(toCheck, name, undefined, meal.title);
    left = takeOut(left, match);
  }
  return {
    matches,
    toBuy: [...toBuy.values()].map(toNeed),
    toCheck: [...toCheck.values()].map(toNeed),
    left,
  };
}

interface Gathered {
  name: string;
  amount?: Amount;
  isCountable: boolean;
  meals: Set<string>;
}

function gather(into: Map<string, Gathered>, name: string, amount: Amount | undefined, meal: string) {
  const key = identify(name)?.key ?? wordsIn(name).join(" ");
  const known = into.get(key);
  if (!known) {
    into.set(key, { name, amount, isCountable: amount !== undefined, meals: new Set([meal]) });
    return;
  }
  known.meals.add(meal);
  const more = amount && known.amount && convert(amount, known.amount.unit);
  if (more === undefined) known.isCountable = false;
  else known.amount = { quantity: known.amount!.quantity + more, unit: known.amount!.unit };
}

const toNeed = ({ name, amount, isCountable, meals }: Gathered): PlannedNeed => ({
  name,
  amount: (isCountable && amount && toShoppingAmount(amount)) || null,
  meals: [...meals],
});

export interface SuggestedUse {
  productId: string;
  name: string;
  unit: StockedItem["unit"];
  /** How much of it there is, in that unit. */
  available: number;
  /** Empty when the recipe measures it another way, so the person has to say. */
  quantity: number | null;
  /** What the recipe asks for. */
  recipeAmount: Amount | null;
}

const isSmall = (ingredient: MatchedIngredient) =>
  ingredient.quantity === null || ingredient.unit === "tsp" || ingredient.unit === "tbsp";

/**
 * What cooking a dish probably took out of the kitchen, for someone to check. Spoonfuls and
 * pinches are only suggested when the kitchen measures the same way, and are named otherwise.
 */
export function suggestUses({ ingredients }: RecipeMatch): {
  uses: SuggestedUse[];
  leftOut: string[];
} {
  const uses = new Map<string, SuggestedUse>();
  const leftOut: string[] = [];
  for (const ingredient of ingredients) {
    if (ingredient.stock.length === 0) continue;
    const amount = measurable(ingredient);
    if (!amount && isSmall(ingredient)) {
      leftOut.push(ingredient.name);
      continue;
    }
    let needed = amount?.quantity ?? 0;
    for (const product of byProduct(ingredient.stock)) {
      const earlier = uses.get(product.productId);
      const free = product.available - (earlier?.quantity ?? 0);
      const wanted = amount && convert({ quantity: needed, unit: amount.unit }, product.unit);
      const quantity = wanted === undefined ? null : round(Math.min(wanted, free), product.unit, free);
      if (amount && quantity !== null) needed -= convert({ quantity, unit: product.unit }, amount.unit)!;
      if (quantity !== null && quantity <= 0) continue;
      uses.set(product.productId, {
        ...product,
        quantity: quantity === null ? (earlier?.quantity ?? null) : quantity + (earlier?.quantity ?? 0),
        recipeAmount: amount ?? amountsOf(ingredient)[0] ?? null,
      });
      if (!amount) break;
    }
  }
  return { uses: [...uses.values()], leftOut };
}

/** A product can be there in several packages. Its first one decides the unit. */
function byProduct(stock: readonly StockedItem[]) {
  const products = new Map<string, Omit<SuggestedUse, "quantity" | "recipeAmount">>();
  for (const { productId, name, quantity, unit } of stock) {
    const known = products.get(productId);
    if (!known) products.set(productId, { productId, name, unit, available: quantity });
    else known.available = thousandths(known.available + (convert({ quantity, unit }, known.unit) ?? 0));
  }
  return products.values();
}

const SMALLER = { kg: "g", l: "ml", lb: "g" } as const;

/** "270 g" rather than "0.27 kg", as anyone would say it at the stove. */
export function inSmallUnits(quantity: number, unit: StockedItem["unit"], isMetric: boolean): Amount {
  const isLarge = unit === "kg" || unit === "l" || unit === "lb";
  if (!isMetric || !isLarge || quantity >= 1) return { quantity, unit };
  return { quantity: Math.round(convert({ quantity, unit }, SMALLER[unit])!), unit: SMALLER[unit] };
}

const thousandths = (value: number) => Math.round(value * 1000) / 1000;

/** Whole grams and millilitres, as long as there is that much. */
function round(quantity: number, unit: StockedItem["unit"], most: number): number {
  const rounded = unit === "g" || unit === "ml" ? Math.round(quantity) : thousandths(quantity);
  return Math.min(rounded, thousandths(most));
}
