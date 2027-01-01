import { describeNeeds } from "@/components/recipes/describe-match";
import type { RecipeMatch } from "@/lib/recipes/match";
import type { RecipeChoice } from "./meal-form";

/** Favourites first, then what needs the least shopping. What breaks a food rule isn't offered. */
export function recipeChoices(
  matches: readonly RecipeMatch[],
  favourites: ReadonlySet<string>,
): RecipeChoice[] {
  return matches
    .filter(({ rules }) => rules.conflicts.length === 0)
    .sort(
      (a, b) =>
        Number(favourites.has(b.recipe.id)) - Number(favourites.has(a.recipe.id)) ||
        a.toBuy.length - b.toBuy.length ||
        a.recipe.title.localeCompare(b.recipe.title),
    )
    .map((match) => ({
      id: match.recipe.id,
      title: match.recipe.title,
      mealTypes: match.recipe.mealTypes,
      needs: describeNeeds(match),
      isFavourite: favourites.has(match.recipe.id),
    }));
}
