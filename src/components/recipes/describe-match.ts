import { describeDaysLeft } from "@/lib/utilities/calendar";
import type { MatchedIngredient, RecipeMatch } from "@/lib/recipes/match";
import type { StockedItem } from "@/lib/recipes/types";

const list = new Intl.ListFormat("en", { type: "conjunction" });
const namesOf = (items: MatchedIngredient[], most: number) => {
  const names = items.map(({ name }) => name.toLowerCase());
  return names.length <= most
    ? list.format(names)
    : list.format([...names.slice(0, most - 1), `${names.length - most + 1} more`]);
};

/** What stands between the household and this dish, in one line. */
export function describeNeeds({ toBuy, toCheck }: RecipeMatch): string {
  if (toBuy.length > 0) return `Needs ${namesOf(toBuy, 3)}`;
  if (toCheck.length > 0) return `Check there's enough ${namesOf(toCheck, 2)}`;
  return "You have everything";
}

export function describeUse(item: StockedItem): string {
  return item.daysLeft === null
    ? item.name
    : `${item.name}, ${describeDaysLeft(item.daysLeft).toLowerCase()}`;
}

export function describeMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}
