import type { Metadata } from "next";
import Link from "next/link";
import { RecipeGrid } from "@/components/recipes/recipe-card";
import { RecipeFilters } from "@/components/recipes/recipe-filters";
import { MODULES } from "@/constants/navigation";
import {
  groupRecipes,
  RECIPE_GROUPS,
  type RecipeGroup,
  type RecipeMatch,
  totalMinutes,
} from "@/lib/recipes/match";
import { wordsIn } from "@/lib/recipes/identify";
import { type RecipeFilters as Filters, recipeFiltersSchema } from "@/lib/validation/recipes";
import { requireHousehold } from "@/services/households/household-service";
import { listFavourites, matchKitchen } from "@/services/recipes/recipe-service";

export const metadata: Metadata = { title: MODULES.kitchenAssistant.label };

const EMPTY: Record<RecipeGroup, string> = {
  now: "Nothing can be made from what is in the kitchen alone. “Almost there” needs the least shopping.",
  almost: "No recipe is one to three things away.",
  soon: "Nothing near its date fits a recipe here.",
  new: "Every recipe is in one of the other groups.",
};

export default async function KitchenAssistantPage({ searchParams }: PageProps<"/kitchen-assistant">) {
  const filters = recipeFiltersSchema.parse(await searchParams);
  const household = await requireHousehold();
  const [{ matches, rules, hasRules, stock }, favourites] = await Promise.all([
    matchKitchen(household.id),
    listFavourites(household.id),
  ]);
  const { leftOut, ...groups } = groupRecipes(
    matches.filter(
      (match) => fits(match, filters) && (!filters.favourites || favourites.has(match.recipe.id)),
    ),
    rules.cuisines,
  );
  const names = Object.keys(RECIPE_GROUPS) as RecipeGroup[];
  const show = filters.show ?? names.find((name) => groups[name].length > 0) ?? "now";
  const shown = groups[show];
  const isFiltered = Boolean(filters.q || filters.meal || filters.minutes || filters.favourites);

  return (
    <>
      {!hasRules && (
        <p className="mb-5 rounded-container bg-accent px-5 py-4 text-accent-foreground">
          Nobody has said yet what this household can&apos;t eat, so every recipe is shown.{" "}
          <Link href="/settings/food" className="font-medium underline underline-offset-4">
            Add allergies and diets
          </Link>
        </p>
      )}
      <RecipeFilters
        filters={{ ...filters, show }}
        counts={{
          now: groups.now.length,
          almost: groups.almost.length,
          soon: groups.soon.length,
          new: groups.new.length,
        }}
      />
      {shown.length > 0 ? (
        <RecipeGrid matches={shown} favourites={favourites} />
      ) : (
        <p role="status" className="max-w-prose border-t border-border pt-7 text-muted-foreground">
          {filters.favourites && favourites.size === 0
            ? "No favourites yet. Open a recipe and tap the heart to keep it here."
            : isFiltered
              ? "No recipe here matches that. Try another group, or a wider search."
              : stock.length === 0 && show !== "new"
                ? "There is nothing in the kitchen yet. Add groceries, and recipes that use them show up here."
                : EMPTY[show]}
        </p>
      )}
      {leftOut > 0 && (
        <p className="pt-6 text-sm text-muted-foreground">
          {leftOut === 1 ? "1 recipe is" : `${leftOut} recipes are`} left out because of{" "}
          <Link href="/settings/food" className="underline underline-offset-4">
            what you eat
          </Link>
          .
        </p>
      )}
    </>
  );
}

function fits({ recipe }: RecipeMatch, { q, meal, minutes }: Filters): boolean {
  if (meal && !recipe.mealTypes.includes(meal)) return false;
  if (minutes && totalMinutes(recipe) > minutes) return false;
  if (!q) return true;
  const text = wordsIn(
    [recipe.title, recipe.cuisine, ...recipe.ingredients.map(({ name }) => name)].join(" "),
  ).join(" ");
  return wordsIn(q).every((word) => text.includes(word));
}
