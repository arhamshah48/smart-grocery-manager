import type { Metadata } from "next";
import { Shelf } from "@/components/layout/page";
import { FoodRulesForm } from "@/components/settings/food-rules-form";
import { ALLERGENS, DIETS, EXTRA_DIETS, isIngredientKey, KITCHENS, labelOf } from "@/constants/ingredients";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { kitchenOf, NO_FOOD_RULES } from "@/lib/recipes/types";
import { requireHousehold } from "@/services/households/household-service";
import { getFoodRules } from "@/services/recipes/recipe-service";

export const metadata: Metadata = { title: "What we eat" };

export default async function FoodRulesPage() {
  const household = await requireHousehold();
  const rules = (await getFoodRules(household.id)) ?? NO_FOOD_RULES;
  if (canChangeGroceries(household.role)) {
    return (
      <>
        <p className="max-w-prose pb-7 text-muted-foreground">
          One set of rules for everyone at the table. Include children and anyone else without an account.
          Everyone in {household.name} can see and use them.
        </p>
        <FoodRulesForm key={household.id} householdId={household.id} rules={rules} />
      </>
    );
  }
  const kitchen = kitchenOf(rules);
  const extras = EXTRA_DIETS.filter((diet) => rules.diets.includes(diet));
  const lines: [string, string[]][] = [
    ["Kitchen", kitchen ? [KITCHENS[kitchen].label] : []],
    ["Allergies", rules.allergies.map((key) => ALLERGENS[key])],
    ["Also", extras.map((key) => DIETS[key].label)],
    ["Never use", rules.avoided],
    ["Rather not", rules.disliked],
    ["Always in the kitchen", rules.staples.filter(isIngredientKey).map(labelOf)],
    ["Cuisines you like", rules.cuisines],
  ];
  return lines.map(([title, entries]) => (
    <Shelf key={title} title={title}>
      <p className={entries.length > 0 ? undefined : "text-muted-foreground"}>
        {entries.length > 0 ? entries.join(", ") : "None"}
      </p>
    </Shelf>
  ));
}
