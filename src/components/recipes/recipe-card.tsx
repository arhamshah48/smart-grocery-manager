import { Check, Clock, Heart, ShoppingBasket } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type RecipeMatch, totalMinutes } from "@/lib/recipes/match";
import type { StockedItem } from "@/lib/recipes/types";
import { cn } from "@/lib/utilities/cn";
import { describeMinutes, describeNeeds, describeUse } from "./describe-match";
import { DishPicture } from "./dish-picture";

interface RecipeGridProps {
  matches: RecipeMatch[];
  /** IDs of the recipes the household marked. */
  favourites?: ReadonlySet<string>;
}

export function RecipeGrid({ matches, favourites }: RecipeGridProps) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {matches.map((match) => (
        <RecipeCard
          key={match.recipe.id}
          match={match}
          isFavourite={favourites?.has(match.recipe.id) ?? false}
        />
      ))}
    </ul>
  );
}

function RecipeCard({ match, isFavourite }: { match: RecipeMatch; isFavourite: boolean }) {
  const { recipe, toBuy, usesSoon, rules } = match;
  const Icon = toBuy.length > 0 ? ShoppingBasket : Check;
  return (
    <li className="group relative flex min-w-0 flex-col overflow-hidden rounded-container border border-border bg-card transition duration-200 hover:border-foreground/25">
      <DishPicture recipe={recipe} className="max-h-40 object-cover" />
      <div className="grid flex-1 content-start gap-2 p-4">
        <h2 className="text-base leading-snug">
          <Link
            href={`/kitchen-assistant/recipes/${recipe.id}` as Route}
            className="group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:rounded-container"
          >
            {recipe.title}
          </Link>
        </h2>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 figures">
            <Clock className="size-3.5" aria-hidden />
            {describeMinutes(totalMinutes(recipe))}
          </span>
          <span>{recipe.cuisine}</span>
          {isFavourite && (
            <Heart className="size-3.5 fill-current text-primary" role="img" aria-label="Favourite" />
          )}
          {recipe.source === "ai" && <AiLabel />}
        </p>
        <p className="flex items-start gap-2 text-sm">
          <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          {describeNeeds(match)}
        </p>
        {usesSoon[0] && <UseSoon item={usesSoon[0]} />}
        {rules.unsure.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {rules.unsure.length === 1 ? "One label to check" : `${rules.unsure.length} labels to check`}
          </p>
        )}
      </div>
    </li>
  );
}

/** One line each, for the dashboard and for answers. */
export function RecipeRow({ match }: { match: RecipeMatch }) {
  const { recipe, usesSoon } = match;
  return (
    <li className="relative flex items-center gap-4 p-3 hover:bg-muted/50">
      <DishPicture recipe={recipe} className="w-20 shrink-0 rounded-control" />
      <div className="grid min-w-0 gap-0.5">
        <Link
          href={`/kitchen-assistant/recipes/${recipe.id}` as Route}
          className="font-medium break-words after:absolute after:inset-0"
        >
          {recipe.title}
        </Link>
        <p className="text-sm text-muted-foreground">
          {describeMinutes(totalMinutes(recipe))}. {describeNeeds(match)}.
        </p>
        {usesSoon[0] && <UseSoon item={usesSoon[0]} />}
      </div>
    </li>
  );
}

function UseSoon({ item }: { item: StockedItem }) {
  return (
    <p>
      <span
        className={cn(
          "inline-block rounded-md px-2 py-0.5 text-sm font-medium",
          item.freshness === "soon" ? "bg-soon-tint text-soon" : "bg-urgent-tint text-urgent",
        )}
      >
        {describeUse(item)}
      </span>
    </p>
  );
}

export function AiLabel() {
  return (
    <span className="rounded-md border border-foreground/20 px-1.5 py-0.5 text-xs font-medium text-foreground">
      Written by AI
    </span>
  );
}
