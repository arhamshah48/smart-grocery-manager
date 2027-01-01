import { factsOf, type IngredientKey, labelOf, MEAL_TYPES, type MealType } from "@/constants/ingredients";
import { groupRecipes, indexStock, findSwaps, type RecipeMatch, totalMinutes } from "./match";
import { identify, mentionedIn, wordsIn } from "./identify";
import type { FoodRules, StockedItem } from "./types";

export interface PlainAnswer {
  text: string;
  recipeIds: string[];
}
interface KitchenFacts {
  matches: RecipeMatch[];
  rules: FoodRules;
  stock: StockedItem[];
}

const SHOWN = 4;
const list = new Intl.ListFormat("en", { type: "conjunction" });
const either = new Intl.ListFormat("en", { type: "disjunction" });

export interface Wish {
  ingredients: IngredientKey[];
  maxMinutes?: number;
  meal?: MealType;
  usesSoon: boolean;
  cuisine?: string;
}

/** Picks out of a question what recipes can be sorted by. */
export function readWish(question: string, cuisines: readonly string[]): Wish {
  const words = question.toLowerCase();
  const minutes = /(\d{1,3})\s*(?:-\s*)?(?:min|minutes?|mins?)\b/.exec(words)?.[1];
  const hours = /\b(half an hour|an hour|one hour)\b/.exec(words)?.[1];
  const meal = (Object.keys(MEAL_TYPES) as MealType[]).find((type) => words.includes(type));
  const isQuick = /\b(quick|fast|quickly)\b/.test(words);
  return {
    ingredients: mentionedIn(question),
    maxMinutes: minutes
      ? Number(minutes)
      : hours
        ? hours.startsWith("half")
          ? 30
          : 60
        : isQuick
          ? 20
          : undefined,
    meal: meal ?? (/\b(supper|tonight)\b/.test(words) ? "dinner" : undefined),
    usesSoon: /\b(expir\w*|going off|use up|use soon|soon|before (?:it|they)|waste|leftovers?)\b/.test(words),
    cuisine: cuisines.find((cuisine) => words.includes(cuisine.toLowerCase())),
  };
}

export function findRecipes({ matches, rules }: Omit<KitchenFacts, "stock">, wish: Wish): RecipeMatch[] {
  const fits = matches.filter(({ recipe, usesSoon }) => {
    const keys = new Set(recipe.ingredients.map(({ name }) => identify(name)?.key));
    return (
      wish.ingredients.every((key) => keys.has(key)) &&
      (!wish.maxMinutes || totalMinutes(recipe) <= wish.maxMinutes) &&
      (!wish.meal || recipe.mealTypes.includes(wish.meal)) &&
      (!wish.cuisine || recipe.cuisine === wish.cuisine) &&
      (!wish.usesSoon || usesSoon.length > 0)
    );
  });
  const groups = groupRecipes(fits, rules.cuisines);
  return wish.usesSoon
    ? [...new Set([...groups.soon, ...groups.now, ...groups.almost, ...groups.new])]
    : [...groups.now, ...groups.almost, ...groups.new];
}

const ASKS_TO_PLAN = /\b(?:plan|planning)\b.*\b(?:week|meals?|days?)\b|\bmeal plan\b/i;
const ASKS_TO_SWAP = /\b(replace|instead of|substitut\w*|swap|without|out of|don't have|do not have)\b/i;
const ASKS_WHAT_IS_MISSING = /\b(missing|need (?:for|to buy)|buy for|short of)\b/i;

/**
 * Answers the usual questions from the recipes and the kitchen alone, with no AI. It is what
 * people get while no AI is set up, and when the one that is can't be reached.
 */
export function answerPlainly(question: string, kitchen: KitchenFacts): PlainAnswer {
  if (ASKS_TO_PLAN.test(question)) {
    return {
      text:
        "The meal planner can suggest a whole week from what is in your kitchen, and you choose what to keep. " +
        "Open Meal planner and press Suggest meals.",
      recipeIds: [],
    };
  }

  const named = findNamedRecipe(question, kitchen.matches);
  if (named && ASKS_WHAT_IS_MISSING.test(question)) return describeMissing(named);

  const [first] = mentionedIn(question);
  if (first && ASKS_TO_SWAP.test(question)) return describeSwaps(first, kitchen);
  if (named) {
    return named.rules.conflicts.length > 0
      ? {
          text: `${named.recipe.title} doesn't fit your food rules. ${named.rules.conflicts.join(". ")}.`,
          recipeIds: [],
        }
      : describeMissing(named);
  }

  const cuisines = [...new Set(kitchen.matches.map(({ recipe }) => recipe.cuisine))];
  const wish = readWish(question, cuisines);
  const isWish =
    wish.ingredients.length > 0 ||
    wish.maxMinutes ||
    wish.meal ||
    wish.usesSoon ||
    wish.cuisine ||
    /\b(cook|make|eat|recipes?|meals?|hungry|suggest\w*|ideas?)\b/i.test(question);
  if (!isWish) {
    return {
      text:
        "I can find recipes by ingredient, time, meal or cuisine, tell you what a recipe is missing, and " +
        "suggest what to use instead of something. Try “dinner in 30 minutes with spinach”.",
      recipeIds: [],
    };
  }
  const found = findRecipes(kitchen, wish);
  const what = describeWish(wish);
  if (found.length === 0) {
    return {
      text: `No recipe here ${what ? `is ${what}` : "fits"} and keeps to your food rules.`,
      recipeIds: [],
    };
  }
  const shown = found.slice(0, SHOWN);
  const ready = shown.filter(({ toBuy }) => toBuy.length === 0).length;
  const start = `${found.length === 1 ? "One recipe" : `${found.length} recipes`} ${found.length === 1 ? "fits" : "fit"}${what ? `: ${what}` : ""}.`;
  const rest =
    ready === 0
      ? " Each needs something from the shop."
      : ready === shown.length
        ? " You have what these need."
        : ` You have what ${ready === 1 ? "the first one needs" : `the first ${ready} need`}.`;
  return { text: start + rest, recipeIds: shown.map(({ recipe }) => recipe.id) };
}

/** "dinner, up to 20 minutes, with spinach" */
function describeWish({ ingredients, maxMinutes, meal, usesSoon, cuisine }: Wish): string {
  return [
    cuisine,
    meal && MEAL_TYPES[meal].toLowerCase(),
    maxMinutes && `ready in ${maxMinutes} minutes`,
    ingredients.length > 0 && `made with ${list.format(ingredients.map(labelOf))}`,
    usesSoon && "using something near its date",
  ]
    .filter(Boolean)
    .join(", ");
}

function findNamedRecipe(question: string, matches: RecipeMatch[]): RecipeMatch | undefined {
  const asked = ` ${wordsIn(question).join(" ")} `;
  return matches
    .filter(({ recipe }) => asked.includes(` ${wordsIn(recipe.title.split(",")[0]!).join(" ")} `))
    .sort((a, b) => b.recipe.title.length - a.recipe.title.length)[0];
}

function describeMissing({ recipe, toBuy, toCheck, rules }: RecipeMatch): PlainAnswer {
  const names = (items: { name: string }[]) => list.format(items.map(({ name }) => name.toLowerCase()));
  const text = [
    rules.conflicts.length > 0 && `This doesn't fit your food rules. ${rules.conflicts.join(". ")}.`,
    toBuy.length > 0
      ? `For ${recipe.title} you still need ${names(toBuy)}.`
      : `You have everything ${recipe.title} needs.`,
    toCheck.length > 0 && `Check that there is enough ${names(toCheck)}.`,
  ];
  return {
    text: text.filter(Boolean).join(" "),
    recipeIds: rules.conflicts.length > 0 ? [] : [recipe.id],
  };
}

function describeSwaps(key: IngredientKey, { stock, rules }: KitchenFacts): PlainAnswer {
  const swaps = findSwaps(key, indexStock(stock), rules);
  if (swaps.length === 0) {
    const isLimited = (factsOf(key).swaps ?? []).length > 0;
    return {
      text: isLimited
        ? `What usually replaces ${labelOf(key)} doesn't fit your food rules.`
        : `I don't know a good replacement for ${labelOf(key)}.`,
      recipeIds: [],
    };
  }
  const [best, ...others] = [...swaps].sort((a, b) => Number(b.inKitchen) - Number(a.inKitchen));
  const text = [
    `Use ${best!.name} instead of ${labelOf(key)}. ${best!.note}`,
    best!.inKitchen ? "You have some." : `You don't have any ${best!.name} at the moment.`,
    others.length > 0 && `${either.format(others.map((swap) => capitalise(swap.name)))} would work too.`,
  ];
  return { text: text.filter(Boolean).join(" "), recipeIds: [] };
}

/** "Without onion or garlic" is how an answer keeps to the rules, and not a reason to warn. */
const LEFT_OUT =
  /\b(?:without|no|instead of|in place of)\s+(?:any\s+)?[\w-]+(?:\s+(?:or|and)\s+(?:no\s+)?[\w-]+)*/gi;

/** Ingredients an answer talks about that the household's rules leave out. */
export function findForbidden(text: string, check: (name: string) => boolean): string[] {
  return mentionedIn(text.replace(LEFT_OUT, ";")).map(labelOf).filter(check);
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
