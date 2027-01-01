import {
  type Allergen,
  type Diet,
  type Difficulty,
  type Kitchen,
  type MealType,
  USUAL_STAPLES,
} from "@/constants/ingredients";
import type { RecipeUnit } from "./amounts";

export interface RecipeIngredient {
  name: string;
  /** Nothing means "to taste". It never means zero. */
  quantity: number | null;
  unit: RecipeUnit | null;
  /** The same amount said another way, as whoever wrote the recipe put it: 400 g, or 2 onions. */
  otherQuantity: number | null;
  otherUnit: RecipeUnit | null;
  preparation: string | null;
  isOptional: boolean;
}

export interface Recipe {
  id: string;
  title: string;
  summary: string;
  cuisine: string;
  mealTypes: MealType[];
  difficulty: Difficulty;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  vessel: Vessel;
  steps: string[];
  source: "curated" | "ai";
  ingredients: RecipeIngredient[];
}

/** What the drawing of the dish is served in. */
export const VESSELS = ["bowl", "plate", "pan", "glass"] as const;
export type Vessel = (typeof VESSELS)[number];

/** What a household eats and doesn't. The first three are limits. The rest are only preferences. */
export interface FoodRules {
  diets: Diet[];
  allergies: Allergen[];
  /** Anything else nobody should be served, in their own words. */
  avoided: string[];
  disliked: string[];
  cuisines: string[];
  /** Always in the kitchen, so nobody has to count them. */
  staples: string[];
  /** For the assistant to read. Nothing checks these. */
  notes: string | null;
}

/** Before anyone has filled them in. */
export const NO_FOOD_RULES: FoodRules = {
  diets: [],
  allergies: [],
  avoided: [],
  disliked: [],
  cuisines: [],
  staples: [...USUAL_STAPLES],
  notes: null,
};

/** Vegetarian or Pure Jain. Nothing until someone has chosen, and then no recipes are shown. */
export const kitchenOf = ({ diets }: Pick<FoodRules, "diets">): Kitchen | undefined =>
  diets.includes("jain") ? "jain" : diets.includes("vegetarian") ? "vegetarian" : undefined;

/** Something in the kitchen, as far as cooking is concerned. */
export interface StockedItem {
  productId: string;
  name: string;
  quantity: number;
  unit: RecipeUnit;
  freshness: "expired" | "past_best_before" | "today" | "urgent" | "soon" | "fresh" | "undated";
  daysLeft: number | null;
}
