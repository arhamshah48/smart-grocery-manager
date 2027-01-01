import { z } from "zod";
import { MEAL_TYPES, type MealType } from "@/constants/ingredients";
import { name, optionalQuantity, unit } from "./inventory";

export const mealType = z.enum(Object.keys(MEAL_TYPES) as [MealType, ...MealType[]]);
const day = z.iso.date("Choose a day.");
export const MOST_SERVINGS = 24;
const servings = z.coerce
  .number("Enter a number.")
  .int("Enter a whole number.")
  .min(1, "Enter 1 or more.")
  .max(MOST_SERVINGS, `${MOST_SERVINGS} is the most.`);

/** From the address, so anything can be in it. */
export const weekSchema = z.iso.date().optional().catch(undefined);

/** A recipe has its own name. Anything else needs one. */
export const mealSchema = z
  .object({ day, mealType, servings, recipeId: z.uuid().nullable(), title: z.string().trim() })
  .superRefine(({ recipeId, title }, context) => {
    if (recipeId) return;
    const checked = name("what you'll eat", 100).safeParse(title);
    if (!checked.success) {
      context.addIssue({
        code: "custom",
        path: ["title"],
        message: checked.error.issues[0]!.message,
      });
    }
  });
export type MealDetails = z.output<typeof mealSchema>;

export const newMealsSchema = z
  .array(z.object({ id: z.uuid(), details: mealSchema }))
  .min(1, "Choose at least one meal.")
  .max(30);
export type NewMeal = z.output<typeof newMealsSchema>[number];

export const suggestSchema = z.object({
  week: z.iso.date(),
  mealTypes: z.array(mealType).min(1, "Choose at least one meal."),
  servings,
});
export type SuggestInput = z.output<typeof suggestSchema>;

export const cookSchema = z.object({
  uses: z
    .array(z.object({ productId: z.uuid(), quantity: optionalQuantity, unit }))
    .max(40)
    // An empty amount means none was used.
    .transform((uses) =>
      uses.flatMap(({ quantity, ...use }) => (quantity === undefined ? [] : [{ ...use, quantity }])),
    ),
});
export type UsedProduct = z.output<typeof cookSchema>["uses"][number];
