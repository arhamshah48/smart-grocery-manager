import { readdirSync, readFileSync } from "node:fs";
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

const MIGRATIONS = "supabase/migrations";

/** The app's own recipes, read from the migrations that add and remove them, so there is only one copy. */
export function curatedRecipes(): Recipe[] {
  const rows = new Map<string, z.output<typeof schema>[number]>();
  for (const file of readdirSync(MIGRATIONS).sort()) {
    const [before, json] = readFileSync(`${MIGRATIONS}/${file}`, "utf8").split("$recipes$");
    if (!json) continue;
    const [, removed = ""] = /delete from public\.recipes\b([^;]*);/.exec(before!) ?? [];
    for (const [id] of removed.matchAll(/[0-9a-f]{8}-[0-9a-f-]{27}/g)) rows.delete(id);
    for (const row of schema.parse(JSON.parse(json))) rows.set(row.id, row);
  }
  return [...rows.values()].map((row) => ({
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
