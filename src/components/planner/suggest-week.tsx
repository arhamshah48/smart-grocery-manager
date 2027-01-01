"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { addMealsAction, suggestMealsAction } from "@/app/(dashboard)/meal-planner/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { MEAL_TYPES, type MealType } from "@/constants/ingredients";
import { useRunAction } from "@/hooks/use-run-action";
import { MEAL_ORDER } from "@/lib/planner/types";
import { formatWeekday } from "@/lib/utilities/calendar";
import { MOST_SERVINGS } from "@/lib/validation/planner";
import type { RecipeChoice } from "./meal-form";

interface SuggestWeekProps {
  householdId: string;
  week: string;
  locale: string;
  recipes: RecipeChoice[];
  servings: number;
}

export function SuggestWeek(props: SuggestWeekProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button>
          <Sparkles aria-hidden />
          Suggest meals
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Suggest meals"
        description="Picks recipes that use up what is near its date and need little shopping. Nothing is added until you say so."
      >
        <Steps {...props} onDone={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface Pick {
  id: string;
  day: string;
  mealType: MealType;
  /** Empty when the person wants nothing there. */
  recipeId: string;
}

function Steps({
  householdId,
  week,
  locale,
  recipes,
  servings,
  onDone,
}: SuggestWeekProps & { onDone: () => void }) {
  const [mealTypes, setMealTypes] = useState<MealType[]>(["dinner"]);
  const [people, setPeople] = useState(String(servings));
  const [picks, setPicks] = useState<Pick[]>();
  const { run, isPending, error } = useRunAction();

  if (!picks) {
    return (
      <form
        className="grid gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          run(
            () => suggestMealsAction({ week, mealTypes, servings: people }),
            (suggested) => setPicks(suggested.map((pick) => ({ ...pick, id: crypto.randomUUID() }))),
          );
        }}
      >
        <FormError>{error}</FormError>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Which meals</legend>
          <div className="grid grid-cols-2 gap-2">
            {MEAL_ORDER.map((type) => (
              <label
                key={type}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-card px-3 text-sm has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={mealTypes.includes(type)}
                  onChange={(event) =>
                    setMealTypes(
                      event.target.checked ? [...mealTypes, type] : mealTypes.filter((one) => one !== type),
                    )
                  }
                />
                {MEAL_TYPES[type]}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Servings">
          {(control) => (
            <Input
              {...control}
              type="number"
              inputMode="numeric"
              min={1}
              max={MOST_SERVINGS}
              value={people}
              onChange={(event) => setPeople(event.target.value)}
            />
          )}
        </Field>
        <Button type="submit" isPending={isPending}>
          Show suggestions
        </Button>
      </form>
    );
  }

  if (picks.length === 0) {
    return (
      <div className="grid gap-5">
        <p className="text-muted-foreground">
          Every one of those meals is planned already, or no recipe fits what your household eats.
        </p>
        <Button variant="secondary" onClick={() => setPicks(undefined)}>
          Choose other meals
        </Button>
      </div>
    );
  }

  const wanted = picks.filter(({ recipeId }) => recipeId);
  const add = () =>
    run(
      () =>
        addMealsAction(
          householdId,
          wanted.map(({ id, day, mealType, recipeId }) => ({
            id,
            details: { day, mealType, recipeId, title: "", servings: people },
          })),
        ),
      () => {
        toast.success(
          wanted.length === 1 ? "1 meal is on the plan" : `${wanted.length} meals are on the plan`,
        );
        onDone();
      },
    );
  return (
    <div className="grid gap-4">
      <FormError>{error}</FormError>
      <ul className="grid gap-3">
        {picks.map((pick) => {
          const recipe = recipes.find(({ id }) => id === pick.recipeId);
          return (
            <li key={pick.id}>
              <Field
                label={`${formatWeekday(pick.day, locale, "short")}, ${MEAL_TYPES[pick.mealType].toLowerCase()}`}
                hint={recipe?.needs}
              >
                {(control) => (
                  <Select
                    {...control}
                    value={pick.recipeId}
                    onChange={(event) =>
                      setPicks(
                        picks.map((one) =>
                          one.id === pick.id ? { ...one, recipeId: event.target.value } : one,
                        ),
                      )
                    }
                  >
                    <option value="">Nothing</option>
                    {recipes
                      .filter(
                        ({ id, mealTypes: fits }) => fits.includes(pick.mealType) || id === pick.recipeId,
                      )
                      .map(({ id, title }) => (
                        <option key={id} value={id}>
                          {title}
                        </option>
                      ))}
                  </Select>
                )}
              </Field>
            </li>
          );
        })}
      </ul>
      <Button isPending={isPending} disabled={wanted.length === 0} onClick={add}>
        {wanted.length === 1 ? "Add 1 meal" : `Add ${wanted.length} meals`}
      </Button>
    </div>
  );
}
