import { readFileSync } from "node:fs";
import { z } from "zod";
import type { Recipe } from "@/lib/recipes/types";
import { RECIPE_UNITS } from "@/lib/recipes/amounts";
import { VESSELS } from "@/lib/recipes/types";

const unit = z.enum(RECIPE_UNITS);
const schema = z.array(
  z.object({
    id: z.uuid(),
    title: z.string(),
    summary: z.string(),
    cuisine: z.string(),
    meal_types: z.array(z.enum(["breakfast", "lunch", "dinner", "snack"])),
    difficulty: z.enum(["easy", "medium", "hard"]),
    prep_minutes: z.number(),
    cook_minutes: z.number(),
    servings: z.number(),
    vessel: z.enum(VESSELS),
    steps: z.array(z.string()),
    ingredients: z.array(
      z.object({
        name: z.string(),
        quantity: z.number().optional(),
        unit: unit.optional(),
        other_quantity: z.number().optional(),
        other_unit: unit.optional(),
        preparation: z.string().optional(),
        is_optional: z.boolean().default(false),
      }),
    ),
  }),
);

/** The app's own recipes, read from the migration that adds them, so there is only one copy. */
export function curatedRecipes(): Recipe[] {
  const sql = readFileSync("supabase/migrations/20261231235511_curated_recipes.sql", "utf8");
  const [, json] = sql.split("$recipes$");
  return schema.parse(JSON.parse(json!)).map((row) => ({
    id: row.id,
    title: row.title,
    summary: row.summary,
    cuisine: row.cuisine,
    mealTypes: row.meal_types,
    difficulty: row.difficulty,
    prepMinutes: row.prep_minutes,
    cookMinutes: row.cook_minutes,
    servings: row.servings,
    vessel: row.vessel,
    steps: row.steps,
    source: "curated" as const,
    ingredients: row.ingredients.map((item) => ({
      name: item.name,
      quantity: item.quantity ?? null,
      unit: item.unit ?? null,
      otherQuantity: item.other_quantity ?? null,
      otherUnit: item.other_unit ?? null,
      preparation: item.preparation ?? null,
      isOptional: item.is_optional,
    })),
  }));
}
