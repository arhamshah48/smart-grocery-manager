import "server-only";
import { ALLERGENS, DIETS, MEAL_TYPES } from "@/constants/ingredients";
import { type ActionResult, failureFrom, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { formatAmount } from "@/lib/recipes/amounts";
import { answerPlainly, findForbidden, findRecipes, readWish } from "@/lib/recipes/answer";
import { indexStock, matchRecipe, type RecipeMatch, totalMinutes } from "@/lib/recipes/match";
import { checkRules } from "@/lib/recipes/rules";
import type { FoodRules, Recipe, StockedItem } from "@/lib/recipes/types";
import { createClient } from "@/lib/supabase/server";
import type { ChatMessage, NewRecipe } from "@/lib/validation/recipes";
import type { Household } from "@/services/households/household-service";
import { matchKitchen } from "@/services/recipes/recipe-service";
import { type KitchenBrief, recipeAssistant } from "./recipe-assistant";

export interface Answer {
  text: string;
  recipes: RecipeMatch[];
  /** Written by the AI, held against the kitchen and the food rules. Not kept anywhere yet. */
  newRecipe?: { recipe: NewRecipe; match: RecipeMatch };
  /** What the app itself has to add, apart from the AI's words. */
  notes: string[];
  isAi: boolean;
}

/** More than enough to choose from, and it keeps every question about the same size. */
const MOST_RECIPES = 30;
const MOST_GROCERIES = 200;

export async function askAssistant(
  household: Household,
  conversation: ChatMessage[],
): Promise<ActionResult<Answer>> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("count_question", { p_household_id: household.id });
  if (error) return failureFrom("assistant.count", error);

  const kitchen = await matchKitchen(household.id);
  const question = conversation.at(-1)!.text;
  const byId = new Map(kitchen.matches.map((match) => [match.recipe.id, match]));
  const pick = (ids: string[]) =>
    [...new Set(ids)].flatMap((id) => {
      const match = byId.get(id);
      // Checked again on the way out, whoever chose it.
      return match && match.rules.conflicts.length === 0 ? [match] : [];
    });
  const plain = (notes: string[]): ActionResult<Answer> => {
    const { text, recipeIds } = answerPlainly(question, kitchen);
    return success({ text, recipes: pick(recipeIds), notes, isAi: false });
  };

  const assistant = recipeAssistant();
  if (!assistant) return plain([]);

  let reply;
  try {
    reply = await assistant.answer(conversation, briefOn(question, kitchen, household.locale));
  } catch (error) {
    logError("assistant.answer", error);
    return plain(["The AI can't be reached right now. This answer comes from the app's own recipes."]);
  }

  const notes: string[] = [];
  const breaks = (name: string) => checkRules([{ name }], kitchen.rules).conflicts.length > 0;
  const { text: said, newRecipe: written } = reply;
  // What a recipe says to do counts as well as what it lists: "serve with a fried egg".
  const words = [said, written?.title, written?.summary, ...(written?.steps ?? [])].filter(Boolean);
  const forbidden = findForbidden(words.join("\n"), breaks);
  if (forbidden.length > 0) {
    notes.push(`This mentions ${forbidden.join(", ")}, which your food rules leave out.`);
  }
  const answer: Answer = { text: reply.text, recipes: pick(reply.recipeIds), notes, isAi: true };
  if (reply.newRecipe) {
    const match = matchRecipe(asRecipe(reply.newRecipe), indexStock(kitchen.stock), kitchen.rules);
    if (match.rules.conflicts.length > 0) {
      notes.push(
        `The AI also wrote a recipe that breaks your food rules, so it isn't shown. ${match.rules.conflicts.join(". ")}.`,
      );
    } else answer.newRecipe = { recipe: reply.newRecipe, match };
  }
  return success(answer);
}

function asRecipe(recipe: NewRecipe): Recipe {
  return {
    ...recipe,
    id: "new",
    source: "ai",
    ingredients: recipe.ingredients.map((item) => ({ ...item, otherQuantity: null, otherUnit: null })),
  };
}

export function briefOn(
  question: string,
  { matches, rules, stock }: { matches: RecipeMatch[]; rules: FoodRules; stock: StockedItem[] },
  locale: string,
): KitchenBrief {
  const wish = readWish(question, [...new Set(matches.map(({ recipe }) => recipe.cuisine))]);
  const everything = { ingredients: [], usesSoon: false };
  const facts = { matches, rules };
  // What was asked for comes first, then whatever is easiest to make.
  const chosen = [...new Set([...findRecipes(facts, wish), ...findRecipes(facts, everything)])];
  const names = (items: { name: string }[]) => items.map(({ name }) => name);
  return {
    groceries: stock
      .filter(({ freshness }) => freshness !== "expired")
      .slice(0, MOST_GROCERIES)
      .map((item) => ({
        name: item.name,
        amount: formatAmount(item, locale).replace("\u00a0", " "),
        daysLeft: item.daysLeft,
      })),
    recipes: chosen.slice(0, MOST_RECIPES).map(({ recipe, toBuy, toCheck, usesSoon }) => ({
      id: recipe.id,
      title: recipe.title,
      cuisine: recipe.cuisine,
      minutes: totalMinutes(recipe),
      meals: recipe.mealTypes.map((type) => MEAL_TYPES[type]),
      ingredients: names(recipe.ingredients),
      toBuy: names(toBuy),
      toCheck: names(toCheck),
      usesSoon: names(usesSoon),
    })),
    rules: {
      diets: rules.diets.map((diet) => DIETS[diet].label),
      allergies: rules.allergies.map((allergy) => ALLERGENS[allergy]),
      neverUse: rules.avoided,
      disliked: rules.disliked,
      likedCuisines: rules.cuisines,
      notes: rules.notes,
    },
  };
}
