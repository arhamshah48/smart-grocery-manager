import "server-only";
import { type ActionResult, success } from "@/lib/errors";
import { suggestWeek, type Slot } from "@/lib/planner/suggest";
import { MEAL_ORDER } from "@/lib/planner/types";
import { addDays, daysOfWeek, todayIn } from "@/lib/utilities/calendar";
import type { SuggestInput } from "@/lib/validation/planner";
import type { Household } from "@/services/households/household-service";
import { listFavourites, matchKitchen } from "@/services/recipes/recipe-service";
import { listMeals } from "./meal-service";

export type SuggestedMeal = Slot & { recipeId: string };

/** A recipe for each meal nobody has planned yet, from today on. It saves nothing. */
export async function suggestMeals(
  household: Pick<Household, "id" | "timezone">,
  { week, mealTypes, servings }: SuggestInput,
): Promise<ActionResult<SuggestedMeal[]>> {
  const today = todayIn(household.timezone);
  const from = week > today ? today : week;
  const [kitchen, favourites, planned] = await Promise.all([
    matchKitchen(household.id),
    listFavourites(household.id),
    listMeals(household.id, from, addDays(week, 6)),
  ]);
  const slots = daysOfWeek(week)
    .filter((day) => day >= today)
    .flatMap((day) =>
      MEAL_ORDER.filter((mealType) => mealTypes.includes(mealType)).map((mealType) => ({
        day,
        mealType,
      })),
    )
    .filter((slot) => !planned.some(({ day, mealType }) => day === slot.day && mealType === slot.mealType));
  return success(
    suggestWeek(
      slots,
      servings,
      planned.filter(({ day }) => day >= today),
      {
        recipes: kitchen.matches.map(({ recipe }) => recipe),
        stock: kitchen.stock,
        rules: kitchen.rules,
        favourites,
      },
    ),
  );
}
