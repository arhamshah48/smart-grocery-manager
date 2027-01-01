"use client";

import { Check, Heart, Search } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { MEAL_TYPES, type MealType } from "@/constants/ingredients";
import { useActionForm } from "@/hooks/use-action-form";
import type { ActionResult } from "@/lib/errors";
import { formatWeekday } from "@/lib/utilities/calendar";
import { cn } from "@/lib/utilities/cn";
import { type MealDetails, mealSchema, MOST_SERVINGS } from "@/lib/validation/planner";

/** A recipe as far as choosing one is concerned. None of them breaks the household's rules. */
export interface RecipeChoice {
  id: string;
  title: string;
  mealTypes: MealType[];
  /** "Needs spinach", or "You have everything". */
  needs: string;
  isFavourite: boolean;
}

interface MealFormProps {
  initial: {
    day: string;
    mealType: MealType;
    servings: number;
    recipeId: string | null;
    title: string;
  };
  days: string[];
  locale: string;
  /** Left out when the recipe is decided already, such as on its own page. */
  recipes?: RecipeChoice[];
  submitLabel: string;
  submitVariant?: "primary" | "secondary";
  action: (meal: MealDetails) => Promise<ActionResult>;
  onDone: (meal: MealDetails) => void;
  children?: ReactNode;
}

const SHOWN = 6;

/** What, when, and for how many. Used to add a meal and to change one. */
export function MealForm({
  initial,
  days,
  locale,
  recipes,
  submitLabel,
  submitVariant,
  action,
  onDone,
  children,
}: MealFormProps) {
  const { register, onSubmit, isPending, failure, fieldError, form } = useActionForm({
    schema: mealSchema,
    defaultValues: initial,
    action,
    onSuccess: (_, meal) => onDone(meal),
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormError>{failure?.message}</FormError>
      {recipes && (
        <WhatToEat
          initial={initial}
          mealType={form.watch("mealType")}
          recipes={recipes}
          error={fieldError("title")}
          onChange={({ recipeId, title }) => {
            form.setValue("recipeId", recipeId);
            form.setValue("title", title, { shouldValidate: form.formState.isSubmitted });
          }}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Day" error={fieldError("day")} className="col-span-2">
          {(control) => (
            <Select {...control} {...register("day")}>
              {days.map((day) => (
                <option key={day} value={day}>
                  {formatWeekday(day, locale)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Meal" error={fieldError("mealType")}>
          {(control) => (
            <Select {...control} {...register("mealType")}>
              {Object.entries(MEAL_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Servings" error={fieldError("servings")}>
          {(control) => (
            <Input
              {...control}
              type="number"
              inputMode="numeric"
              min={1}
              max={MOST_SERVINGS}
              {...register("servings")}
            />
          )}
        </Field>
      </div>
      <Button type="submit" variant={submitVariant} isPending={isPending}>
        {submitLabel}
      </Button>
      {children}
    </form>
  );
}

interface WhatToEatProps {
  initial: { recipeId: string | null; title: string };
  mealType: MealType;
  recipes: RecipeChoice[];
  error?: string;
  onChange: (choice: { recipeId: string | null; title: string }) => void;
}

/** One field for both: what is typed finds recipes, and is the meal's name when none is picked. */
function WhatToEat({ initial, mealType, recipes, error, onChange }: WhatToEatProps) {
  const [text, setText] = useState(initial.title);
  const [chosen, setChosen] = useState(initial.recipeId);
  const words = chosen ? [] : text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = recipes.filter(({ id, title, mealTypes }) =>
    chosen
      ? id === chosen
      : words.length > 0
        ? words.every((word) => title.toLowerCase().includes(word))
        : mealTypes.includes(mealType),
  );

  const choose = (recipe: RecipeChoice) => {
    const isSame = recipe.id === chosen;
    setChosen(isSame ? null : recipe.id);
    setText(isSame ? "" : recipe.title);
    onChange(isSame ? { recipeId: null, title: "" } : { recipeId: recipe.id, title: recipe.title });
  };

  return (
    <div className="grid gap-2">
      <Field
        label="What to eat"
        error={error}
        hint={chosen ? undefined : "Pick a recipe, or type anything, such as leftovers."}
      >
        {(control) => (
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              {...control}
              autoComplete="off"
              maxLength={100}
              value={text}
              className="pl-9"
              onChange={(event) => {
                setText(event.target.value);
                setChosen(null);
                onChange({ recipeId: null, title: event.target.value });
              }}
            />
          </div>
        )}
      </Field>
      {found.length > 0 && (
        <ul aria-label="Recipes" className="grid max-h-56 gap-1 overflow-y-auto">
          {found.slice(0, SHOWN).map((recipe) => (
            <li key={recipe.id}>
              <button
                type="button"
                aria-pressed={recipe.id === chosen}
                onClick={() => choose(recipe)}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-1.5 text-left text-sm transition-colors",
                  recipe.id === chosen ? "bg-accent text-accent-foreground" : "hover:bg-foreground/5",
                )}
              >
                <span className="grid min-w-0 flex-1">
                  <span className="font-medium">{recipe.title}</span>
                  <span className={recipe.id === chosen ? undefined : "text-muted-foreground"}>
                    {recipe.needs}
                  </span>
                </span>
                {recipe.isFavourite && (
                  <Heart className="size-4 shrink-0 fill-current text-primary" aria-label="Favourite" />
                )}
                {recipe.id === chosen && <Check className="size-4 shrink-0" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
