import type { Route } from "next";
import type { RecipeFilters } from "@/lib/validation/recipes";

/** Leaves out whatever isn't set, so addresses stay short. */
export function recipesPath({ show, q, meal, minutes, favourites }: RecipeFilters): Route {
  const query = new URLSearchParams();
  if (show) query.set("show", show);
  if (q) query.set("q", q);
  if (meal) query.set("meal", meal);
  if (minutes) query.set("minutes", String(minutes));
  if (favourites) query.set("favourites", "1");
  return (query.size > 0 ? `/kitchen-assistant?${query}` : "/kitchen-assistant") as Route;
}
