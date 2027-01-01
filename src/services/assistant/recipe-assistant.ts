import "server-only";
import { assistantEnv } from "@/lib/env";
import type { ChatMessage, NewRecipe } from "@/lib/validation/recipes";
import { claudeAssistant } from "./claude-assistant";

/**
 * What the assistant is told. Only what cooking needs: no names, prices, places or anything
 * that says who the household is. Recipes that break a rule are left out before this is made.
 */
export interface KitchenBrief {
  /** "300 g, 2 days left", by what it is. */
  groceries: { name: string; amount: string; daysLeft: number | null }[];
  recipes: {
    id: string;
    title: string;
    cuisine: string;
    minutes: number;
    meals: string[];
    ingredients: string[];
    toBuy: string[];
    toCheck: string[];
    usesSoon: string[];
  }[];
  rules: {
    diets: string[];
    allergies: string[];
    neverUse: string[];
    disliked: string[];
    likedCuisines: string[];
    notes: string | null;
  };
}

export interface AssistantReply {
  text: string;
  /** From the recipes it was given. Anything else is ignored. */
  recipeIds: string[];
  /** One it wrote itself, when none of those fit. Not checked against the rules yet. */
  newRecipe: NewRecipe | null;
}

/** To use another service, write one of these for it and return it below. */
export interface RecipeAssistant {
  /** Who is sent the question, to tell people. */
  provider: string;
  /** Throws if it can't be reached, or if the answer isn't in the right shape. */
  answer(conversation: ChatMessage[], brief: KitchenBrief): Promise<AssistantReply>;
}

/** Nothing until a key is set. The app then answers from its recipes alone, and says so. */
export function recipeAssistant(): RecipeAssistant | undefined {
  const settings = assistantEnv();
  return settings && claudeAssistant(settings);
}
