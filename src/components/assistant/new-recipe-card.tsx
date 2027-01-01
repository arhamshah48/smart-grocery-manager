"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveRecipeAction } from "@/app/(dashboard)/kitchen-assistant/actions";
import { describeMinutes, describeNeeds } from "@/components/recipes/describe-match";
import { DishPicture } from "@/components/recipes/dish-picture";
import { IngredientList } from "@/components/recipes/ingredient-list";
import { AiLabel } from "@/components/recipes/recipe-card";
import { RuleNotes } from "@/components/recipes/rule-notes";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { type RecipeMatch, totalMinutes } from "@/lib/recipes/match";
import type { NewRecipe } from "@/lib/validation/recipes";

interface NewRecipeCardProps {
  recipe: NewRecipe;
  match: RecipeMatch;
  householdId: string;
  locale: string;
  canKeep: boolean;
}

/** A recipe the AI just wrote. It only exists here until someone keeps it. */
export function NewRecipeCard({ recipe, match, householdId, locale, canKeep }: NewRecipeCardProps) {
  // The same ID when it is tried again, so it isn't kept twice.
  const [id] = useState(() => crypto.randomUUID());
  const [isKept, setIsKept] = useState(false);
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const keep = () =>
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await saveRecipeAction(householdId, id, recipe);
        if (!result.ok) return setError(result.message);
        setIsKept(true);
        toast.success(`${recipe.title} is in your recipes`);
      } catch {
        setError("We can't reach the server. Check your connection and try again.");
      }
    });

  return (
    <article className="overflow-hidden rounded-container border border-border bg-card">
      <div className="flex flex-wrap items-center gap-4 p-4">
        <DishPicture recipe={match.recipe} className="w-28 shrink-0 rounded-control" />
        <div className="grid min-w-48 flex-1 gap-1">
          <h2 className="text-base">{recipe.title}</h2>
          <p className="text-sm text-muted-foreground">
            {describeMinutes(totalMinutes(match.recipe))}, serves {recipe.servings}. {describeNeeds(match)}.
          </p>
          <p>
            <AiLabel />
          </p>
        </div>
        {isKept ? (
          <Button asChild variant="secondary">
            <Link href={`/kitchen-assistant/recipes/${id}` as Route}>Open recipe</Link>
          </Button>
        ) : (
          canKeep && (
            <Button onClick={keep} isPending={isPending}>
              Keep recipe
            </Button>
          )
        )}
      </div>
      <div className="grid gap-5 border-t border-border p-4">
        <FormError>{error}</FormError>
        <p>{recipe.summary}</p>
        <RuleNotes rules={match.rules} />
        <IngredientList ingredients={match.ingredients} locale={locale} />
        <ol className="grid list-decimal gap-2 pl-5">
          {recipe.steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
        <p className="text-sm text-muted-foreground">
          Nobody has tested this recipe. Make sure meat, fish and eggs are cooked through.
        </p>
      </div>
    </article>
  );
}
