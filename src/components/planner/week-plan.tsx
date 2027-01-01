"use client";

import { Check, CircleAlert, CookingPot, Plus, ShoppingBasket } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  addMealsAction,
  removeMealAction,
  undoCookingAction,
  updateMealAction,
} from "@/app/(dashboard)/meal-planner/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/field";
import { MEAL_TYPES, type MealType } from "@/constants/ingredients";
import { useRequestId } from "@/hooks/use-request-id";
import { useRunAction } from "@/hooks/use-run-action";
import { MEAL_ORDER, type PlannedMeal } from "@/lib/planner/types";
import { formatWeekday } from "@/lib/utilities/calendar";
import { cn } from "@/lib/utilities/cn";
import { MealForm, type RecipeChoice } from "./meal-form";

export interface ShownMeal extends PlannedMeal {
  /** How many things have to be bought for it, after the meals before it. */
  toBuy: number;
  /** The household's food rules changed after it was planned. */
  hasConflict: boolean;
}

interface WeekPlanProps {
  householdId: string;
  days: string[];
  today: string;
  locale: string;
  meals: ShownMeal[];
  recipes: RecipeChoice[];
  servings: number;
  canChange: boolean;
}

type Opened = { day: string; mealType: MealType } | { meal: ShownMeal };

/** A row for each day. On a large screen each meal has its column, and on a phone they stack. */
export function WeekPlan(props: WeekPlanProps) {
  const { days, today, locale, meals, canChange } = props;
  const [opened, setOpened] = useState<Opened>();
  const [isOpen, setIsOpen] = useState(false);
  // What is open stays known while the dialog slides away.
  const open = (next: Opened) => {
    setOpened(next);
    setIsOpen(true);
  };

  return (
    <>
      <div className="overflow-hidden rounded-container border border-border bg-card">
        <div
          aria-hidden
          className="hidden border-b border-border text-sm text-muted-foreground lg:grid lg:grid-cols-[8rem_repeat(4,minmax(0,1fr))]"
        >
          <span />
          {MEAL_ORDER.map((type) => (
            <span key={type} className="px-3 py-2">
              {MEAL_TYPES[type]}
            </span>
          ))}
        </div>
        <ul className="divide-y divide-border">
          {days.map((day) => (
            <li
              key={day}
              className={cn(
                "grid gap-2 p-4 lg:grid-cols-[8rem_repeat(4,minmax(0,1fr))] lg:gap-0 lg:p-0",
                day === today && "bg-accent/45",
                // On a phone, days gone by with nothing in them only push today down.
                day < today &&
                  days.includes(today) &&
                  !meals.some((meal) => meal.day === day) &&
                  "max-lg:hidden",
              )}
            >
              <div className="flex items-center justify-between lg:items-start lg:p-3">
                <h2 className="text-base lg:text-sm">
                  <span className="block">{formatWeekday(day, locale, "short")}</span>
                  {day === today && <span className="block text-sm font-normal text-primary">Today</span>}
                </h2>
                {canChange && (
                  <Button
                    variant="ghost"
                    className="-mr-2 lg:hidden"
                    aria-label={`Add a meal on ${formatWeekday(day, locale)}`}
                    onClick={() => open({ day, mealType: firstFree(meals, day) })}
                  >
                    <Plus aria-hidden />
                    Add
                  </Button>
                )}
              </div>
              {MEAL_ORDER.map((mealType) => (
                <Slot
                  key={mealType}
                  meals={meals.filter((meal) => meal.day === day && meal.mealType === mealType)}
                  mealType={mealType}
                  onOpen={canChange ? (meal) => open({ meal }) : undefined}
                  onAdd={canChange ? () => open({ day, mealType }) : undefined}
                  addLabel={`Add ${MEAL_TYPES[mealType].toLowerCase()} on ${formatWeekday(day, locale)}`}
                />
              ))}
            </li>
          ))}
        </ul>
      </div>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        {opened &&
          ("meal" in opened ? (
            <EditMeal key={opened.meal.id} {...props} meal={opened.meal} onDone={() => setIsOpen(false)} />
          ) : (
            <AddMeal
              key={`${opened.day} ${opened.mealType}`}
              {...props}
              slot={opened}
              onDone={() => setIsOpen(false)}
            />
          ))}
      </Dialog>
    </>
  );
}

const firstFree = (meals: ShownMeal[], day: string): MealType =>
  (["dinner", "lunch", "breakfast", "snack"] as const).find(
    (type) => !meals.some((meal) => meal.day === day && meal.mealType === type),
  ) ?? "snack";

interface SlotProps {
  meals: ShownMeal[];
  mealType: MealType;
  onOpen?: (meal: ShownMeal) => void;
  onAdd?: () => void;
  addLabel: string;
}

function Slot({ meals, mealType, onOpen, onAdd, addLabel }: SlotProps) {
  return (
    <div
      className={cn(
        "group/slot min-w-0 content-start gap-1 lg:grid lg:min-h-21 lg:border-l lg:border-border lg:p-1.5",
        meals.length > 0 ? "grid" : "hidden",
      )}
    >
      {meals.length > 0 && (
        <h3 className="text-sm font-normal text-muted-foreground lg:sr-only">{MEAL_TYPES[mealType]}</h3>
      )}
      {meals.map((meal) => (
        <Meal key={meal.id} meal={meal} onOpen={onOpen} />
      ))}
      {onAdd && (
        <button
          type="button"
          aria-label={addLabel}
          onClick={onAdd}
          className={cn(
            "hidden items-center justify-center rounded-control text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground lg:flex",
            meals.length > 0
              ? "h-7 opacity-0 group-hover/slot:opacity-100 focus-visible:opacity-100"
              : "h-full min-h-18",
          )}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

function Meal({ meal, onOpen }: { meal: ShownMeal; onOpen?: (meal: ShownMeal) => void }) {
  const content = (
    <>
      <span className={cn("font-medium break-words", meal.isCooked && "text-muted-foreground")}>
        {meal.title}
      </span>
      <span className="flex flex-wrap gap-x-3 text-muted-foreground">
        <Status meal={meal} />
      </span>
    </>
  );
  const className =
    "grid w-full min-w-0 animate-settle gap-0.5 rounded-control border border-border bg-background px-3 py-2 text-left text-sm";
  if (onOpen) {
    return (
      <button
        type="button"
        onClick={() => onOpen(meal)}
        className={cn(className, "transition hover:border-foreground/25 active:scale-[0.98]")}
      >
        {content}
      </button>
    );
  }
  return meal.recipeId ? (
    <Link href={recipePath(meal)} className={className}>
      {content}
    </Link>
  ) : (
    <p className={className}>{content}</p>
  );
}

function Status({ meal: { isCooked, hasConflict, toBuy, servings } }: { meal: ShownMeal }) {
  const [Icon, text] = isCooked
    ? [Check, "Cooked"]
    : hasConflict
      ? [CircleAlert, "Breaks a food rule"]
      : toBuy > 0
        ? [ShoppingBasket, `${toBuy} to buy`]
        : [undefined, servings === 1 ? "1 serving" : `${servings} servings`];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        hasConflict && !isCooked && "font-medium text-expired",
      )}
    >
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden />}
      {text}
    </span>
  );
}

const recipePath = ({ recipeId, servings }: PlannedMeal) =>
  `/kitchen-assistant/recipes/${recipeId}?servings=${servings}` as Route;

function AddMeal({
  householdId,
  days,
  locale,
  recipes,
  servings,
  slot,
  onDone,
}: WeekPlanProps & { slot: { day: string; mealType: MealType }; onDone: () => void }) {
  const request = useRequestId();
  return (
    <DialogContent title="Add a meal">
      <MealForm
        initial={{ ...slot, servings, recipeId: null, title: "" }}
        days={days}
        locale={locale}
        recipes={recipes}
        submitLabel="Add to plan"
        action={(details) => addMealsAction(householdId, [{ id: request.idFor(details), details }])}
        onDone={({ title }) => {
          request.finish();
          toast.success(`${title} is on the plan`);
          onDone();
        }}
      />
    </DialogContent>
  );
}

function EditMeal({
  householdId,
  days,
  locale,
  recipes,
  meal,
  onDone,
}: WeekPlanProps & { meal: ShownMeal; onDone: () => void }) {
  const { run, isPending, error } = useRunAction();
  const details = {
    day: meal.day,
    mealType: meal.mealType,
    servings: meal.servings,
    recipeId: meal.recipeId,
    title: meal.title,
  };
  const putBack = async () => {
    const result = await addMealsAction(householdId, [{ id: meal.id, details }]).catch(() => undefined);
    if (!result?.ok) toast.error(result?.message ?? "We can't reach the server. Add the meal again later.");
  };
  const remove = () =>
    run(
      () => removeMealAction(meal.id),
      () => {
        toast.success(`${meal.title} is off the plan`, {
          // What a cooked meal used stays used, so that one can't simply come back.
          action: meal.isCooked ? undefined : { label: "Undo", onClick: () => void putBack() },
        });
        onDone();
      },
    );
  const openRecipe = meal.recipeId && (
    <Button asChild variant="secondary">
      <Link href={recipePath(meal)}>Open recipe</Link>
    </Button>
  );
  const removeButton = (
    <Button variant="ghost" isPending={isPending} onClick={remove}>
      Remove from plan
    </Button>
  );

  if (meal.isCooked) {
    return (
      <DialogContent
        title={meal.title}
        description={`Cooked. ${MEAL_TYPES[meal.mealType]}, ${formatWeekday(meal.day, locale)}.`}
      >
        <div className="grid gap-2">
          <FormError>{error}</FormError>
          {openRecipe}
          <Button
            variant="secondary"
            isPending={isPending}
            onClick={() =>
              run(
                () => undoCookingAction(meal.id),
                () => {
                  toast.success("What it used is back in the kitchen");
                  onDone();
                },
              )
            }
          >
            It wasn&apos;t cooked
          </Button>
          {removeButton}
        </div>
      </DialogContent>
    );
  }
  return (
    <DialogContent
      title={meal.title}
      // Otherwise the first field gets it, and a phone's keyboard covers the rest.
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
      }}
    >
      <div className="mb-5 grid gap-2 sm:grid-cols-2">
        <Button asChild>
          <Link href={`/meal-planner/${meal.id}/cook` as Route}>
            <CookingPot aria-hidden />
            Mark as cooked
          </Link>
        </Button>
        {openRecipe}
      </div>
      <MealForm
        initial={details}
        days={days}
        locale={locale}
        recipes={recipes}
        submitLabel="Save changes"
        submitVariant="secondary"
        action={(changed) => updateMealAction(meal.id, changed)}
        onDone={() => {
          toast.success("Plan updated");
          onDone();
        }}
      >
        <FormError>{error}</FormError>
        {removeButton}
      </MealForm>
    </DialogContent>
  );
}
