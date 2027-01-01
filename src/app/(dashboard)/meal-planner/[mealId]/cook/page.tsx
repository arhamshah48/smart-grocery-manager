import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader, Shelf } from "@/components/layout/page";
import { CookForm } from "@/components/planner/cook-form";
import { RuleNotes } from "@/components/recipes/rule-notes";
import { Button } from "@/components/ui/button";
import { MEAL_TYPES } from "@/constants/ingredients";
import { formatQuantity, MEASUREMENT_UNITS } from "@/constants/units";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { inSmallUnits, suggestUses } from "@/lib/planner/kitchen";
import { formatAmount } from "@/lib/recipes/amounts";
import { formatWeekday } from "@/lib/utilities/calendar";
import { idSchema } from "@/lib/validation/households";
import { requireHousehold } from "@/services/households/household-service";
import { findMeal } from "@/services/planner/meal-service";
import { findRecipeMatch } from "@/services/recipes/recipe-service";

export const metadata: Metadata = { title: "Mark as cooked" };

const list = new Intl.ListFormat("en", { type: "conjunction" });

export default async function CookPage({ params }: PageProps<"/meal-planner/[mealId]/cook">) {
  const id = idSchema.safeParse((await params).mealId);
  if (!id.success) notFound();
  const household = await requireHousehold();
  const meal = await findMeal(household.id, id.data);
  if (!meal) notFound();
  if (meal.isCooked || !canChangeGroceries(household.role)) redirect("/meal-planner");

  const match = meal.recipeId ? await findRecipeMatch(household.id, meal.recipeId, meal.servings) : undefined;
  const { uses, leftOut } = match ? suggestUses(match) : { uses: [], leftOut: [] };

  return (
    <>
      <PageHeader
        title={meal.title}
        description={`${MEAL_TYPES[meal.mealType]} on ${formatWeekday(meal.day, household.locale)}, ${meal.servings === 1 ? "1 serving" : `${meal.servings} servings`}`}
        action={
          <Button asChild variant="secondary">
            <Link href="/meal-planner">Back to the plan</Link>
          </Button>
        }
      />
      {match && <RuleNotes rules={match.rules} />}
      <Shelf
        title="What it used"
        description={
          uses.length > 0
            ? "Worked out from the recipe. Change what was different, and empty what you didn't use."
            : undefined
        }
      >
        <div className="grid gap-5">
          {uses.length === 0 && (
            <p className="max-w-prose text-muted-foreground">
              {meal.recipeId
                ? "Nothing in the kitchen matches this recipe, so nothing will be taken out."
                : "There is no recipe for this, so nothing will be taken out. If it used something, record that in the inventory."}
            </p>
          )}
          <CookForm
            mealId={meal.id}
            system={household.measurementSystem}
            backTo="/meal-planner"
            uses={uses.flatMap(({ productId, name, available, recipeAmount, ...use }) => {
              const used = inSmallUnits(
                use.quantity ?? 0,
                use.unit,
                household.measurementSystem === "metric",
              );
              const stockUnit = MEASUREMENT_UNITS.find((known) => known === use.unit);
              const unit = MEASUREMENT_UNITS.find((known) => known === used.unit);
              if (!stockUnit || !unit) return [];
              return [
                {
                  productId,
                  name,
                  inKitchen: formatQuantity(available, stockUnit, household.locale),
                  quantity: use.quantity === null ? null : used.quantity,
                  unit,
                  recipeSays:
                    use.quantity === null && recipeAmount
                      ? formatAmount(recipeAmount, household.locale)
                      : undefined,
                },
              ];
            })}
          />
          {leftOut.length > 0 && (
            <p className="max-w-prose text-sm text-muted-foreground">
              Spoonfuls and pinches of {list.format(leftOut.map((name) => name.toLowerCase()))} aren&apos;t
              counted.
            </p>
          )}
        </div>
      </Shelf>
    </>
  );
}
