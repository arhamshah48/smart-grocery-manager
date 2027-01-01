import { z } from "zod";
import {
  type Allergen,
  ALLERGENS,
  CUISINES,
  DIFFICULTIES,
  type Difficulty,
  EXTRA_DIETS,
  type Kitchen,
  KITCHENS,
  MEAL_TYPES,
  type MealType,
  STAPLES,
} from "@/constants/ingredients";
import { RECIPE_UNITS } from "@/lib/recipes/amounts";
import { RECIPE_GROUPS, type RecipeGroup } from "@/lib/recipes/match";
import { VESSELS } from "@/lib/recipes/types";
import { optionalText } from "./inventory";

const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as [K, ...K[]];
const mealType = z.enum(keysOf<MealType>(MEAL_TYPES));

/** "Kiwi, blue cheese" as people type it, one entry for each thing. */
const typedList = z
  .union([z.string().max(2000), z.array(z.string())])
  .transform((value) => {
    const entries = (typeof value === "string" ? value.split(/[,;\n]/) : value)
      .map((entry) => entry.trim().replace(/\s+/g, " "))
      .filter(Boolean);
    return [...new Map(entries.map((entry) => [entry.toLowerCase(), entry])).values()];
  })
  .refine((entries) => entries.length <= 40, "Name 40 things or fewer.")
  .refine((entries) => entries.every((entry) => entry.length <= 60), "Use 60 characters or fewer for each.");

export const kitchenSchema = z.enum(keysOf<Kitchen>(KITCHENS), "Choose Vegetarian or Pure Jain.");

export const foodRulesSchema = z.object({
  kitchen: kitchenSchema,
  /** What comes on top of that. */
  diets: z.array(z.enum(EXTRA_DIETS)).max(20),
  allergies: z.array(z.enum(keysOf<Allergen>(ALLERGENS))).max(40),
  avoided: typedList,
  disliked: typedList,
  cuisines: z.array(z.enum(CUISINES)).max(40),
  staples: z.array(z.enum(STAPLES)).max(40),
  notes: optionalText(500),
});
export type FoodRulesInput = z.output<typeof foodRulesSchema>;

export const MINUTES = [15, 30, 45] as const;

/** From the address, so anything can be in it. What makes no sense is ignored. */
export const recipeFiltersSchema = z.object({
  show: z.enum(keysOf<RecipeGroup>(RECIPE_GROUPS)).optional().catch(undefined),
  q: z.string().trim().max(80).catch("").default(""),
  meal: mealType.optional().catch(undefined),
  minutes: z.coerce
    .number()
    .refine((value) => (MINUTES as readonly number[]).includes(value))
    .optional()
    .catch(undefined),
  favourites: z
    .literal("1")
    .transform(() => true)
    .optional()
    .catch(undefined),
});
export type RecipeFilters = z.output<typeof recipeFiltersSchema>;

export const servingsSchema = z.coerce.number().int().min(1).max(24).optional().catch(undefined);

const amount = z.number().positive().max(99_999).nullable();
const unit = z.enum(RECIPE_UNITS).nullable();
const line = (max: number) => z.string().trim().min(1).max(max);

/** A whole recipe, as the assistant writes it. Checked when it arrives and again when it is kept. */
export const newRecipeSchema = z.object({
  title: line(100),
  summary: line(300),
  cuisine: line(40),
  mealTypes: z.array(mealType).min(1).max(4),
  difficulty: z.enum(keysOf<Difficulty>(DIFFICULTIES)),
  prepMinutes: z.number().int().min(0).max(1440),
  cookMinutes: z.number().int().min(0).max(1440),
  servings: z.number().int().min(1).max(24),
  vessel: z.enum(VESSELS),
  ingredients: z
    .array(
      z
        .object({
          name: line(80),
          quantity: amount,
          unit,
          preparation: z.string().trim().max(100).nullable(),
          isOptional: z.boolean(),
        })
        // An amount without a unit is a count, and a unit without an amount says nothing.
        .transform((item) => ({
          ...item,
          unit: item.quantity === null ? null : (item.unit ?? "item"),
          preparation: item.preparation || null,
        })),
    )
    .min(1)
    .max(40),
  steps: z.array(line(600)).min(1).max(20),
});
export type NewRecipe = z.output<typeof newRecipeSchema>;

export const chatSchema = z
  .array(z.object({ from: z.enum(["person", "assistant"]), text: z.string().trim().min(1).max(2000) }))
  .min(1)
  .max(20)
  .refine((messages) => messages.at(-1)?.from === "person" && messages.at(-1)!.text.length <= 500, {
    message: "Use 500 characters or fewer.",
  });
export type ChatMessage = z.output<typeof chatSchema>[number];
