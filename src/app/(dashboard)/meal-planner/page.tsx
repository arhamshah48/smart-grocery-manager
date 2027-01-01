import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { SuggestWeek } from "@/components/planner/suggest-week";
import { WeekPlan } from "@/components/planner/week-plan";
import { recipeChoices } from "@/components/planner/recipe-choices";
import { ChooseKitchen } from "@/components/recipes/choose-kitchen";
import { AddAllToListButton } from "@/components/shopping/add-to-list-button";
import { Button } from "@/components/ui/button";
import { MODULES } from "@/constants/navigation";
import { formatQuantity } from "@/constants/units";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { type PlannedNeed, workOutNeeds } from "@/lib/planner/kitchen";
import { addDays, daysOfWeek, formatWeek, todayIn, weekOf } from "@/lib/utilities/calendar";
import { weekSchema } from "@/lib/validation/planner";
import { requireHousehold } from "@/services/households/household-service";
import { listMembers } from "@/services/households/member-service";
import { findUsualServings, listMeals } from "@/services/planner/meal-service";
import { listFavourites, matchKitchen } from "@/services/recipes/recipe-service";
import { listShoppingLists, listWanted } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: MODULES.mealPlanner.label };

const list = new Intl.ListFormat("en", { type: "conjunction" });

export default async function MealPlannerPage({ searchParams }: PageProps<"/meal-planner">) {
  const household = await requireHousehold();
  const today = todayIn(household.timezone);
  const thisWeek = weekOf(today, household.weekStartsOn);
  const week = weekOf(weekSchema.parse((await searchParams).week) ?? today, household.weekStartsOn);
  const days = daysOfWeek(week);
  const isPast = days[6]! < today;

  const [meals, kitchen, favourites, lists, wanted, members, usualServings] = await Promise.all([
    // From today, because what is eaten before this week starts isn't there any more.
    listMeals(household.id, week > today ? today : week, days[6]!),
    matchKitchen(household.id),
    listFavourites(household.id),
    listShoppingLists(household.id),
    listWanted(household),
    listMembers(household.id),
    findUsualServings(household.id),
  ]);
  const byId = new Map(kitchen.matches.map((match) => [match.recipe.id, match]));
  const needs = workOutNeeds(
    meals.filter(({ day }) => day >= today),
    new Map(kitchen.matches.map(({ recipe }) => [recipe.id, recipe])),
    kitchen.stock,
    kitchen.rules,
  );
  const shown = meals
    .filter(({ day }) => day >= week)
    .map((meal) => ({
      ...meal,
      toBuy: needs.matches.get(meal.id)?.toBuy.length ?? 0,
      hasConflict: Boolean(meal.recipeId && byId.get(meal.recipeId)?.rules.conflicts.length),
    }));
  const listed = new Set(wanted.map(({ name }) => name.toLowerCase()));
  const toBuy = needs.toBuy.filter(({ name }) => !listed.has(name.toLowerCase()));
  const canChange = canChangeGroceries(household.role);
  const servings = usualServings ?? Math.max(members.length, 2);
  // Meals can be typed in before anyone has chosen. Recipes wait.
  const recipes = kitchen.kind ? recipeChoices(kitchen.matches, favourites) : [];

  return (
    <>
      <PageHeader
        title="Meal planner"
        description={formatWeek(week, household.locale)}
        action={
          canChange &&
          !isPast &&
          kitchen.kind && (
            <SuggestWeek
              key={week}
              householdId={household.id}
              week={week}
              locale={household.locale}
              recipes={recipes}
              servings={servings}
            />
          )
        }
      />
      {!kitchen.kind && canChange && <ChooseKitchen householdId={household.id} canChange />}
      <nav aria-label="Weeks" className="flex flex-wrap items-center gap-2 pb-5">
        <WeekLink week={addDays(week, -7)}>
          <ChevronLeft aria-hidden />
          Week before
        </WeekLink>
        <WeekLink week={addDays(week, 7)}>
          Week after
          <ChevronRight aria-hidden />
        </WeekLink>
        {week !== thisWeek && (
          <Button asChild variant="ghost">
            <Link href="/meal-planner">This week</Link>
          </Button>
        )}
      </nav>
      <div className="pb-7">
        <WeekPlan
          householdId={household.id}
          days={days}
          today={today}
          locale={household.locale}
          meals={shown}
          recipes={recipes}
          servings={servings}
          canChange={canChange}
        />
        {shown.length === 0 && (
          <p className="max-w-prose pt-5 text-muted-foreground">
            {isPast
              ? "Nothing was planned that week."
              : canChange
                ? kitchen.kind
                  ? "Nothing planned yet. Add a meal to any day, or ask for suggestions that use up what you have."
                  : "Nothing planned yet. Add a meal to any day."
                : "Nothing planned yet. When someone plans a meal, it shows up here."}
          </p>
        )}
      </div>
      {!isPast && needs.matches.size > 0 && (
        <Shelf
          title="To buy"
          count={needs.toBuy.length || undefined}
          description="After what is in the kitchen, in the order the meals are eaten."
          action={
            canChange &&
            toBuy.length > 0 && (
              <AddAllToListButton
                lists={lists}
                label={`Add ${toBuy.length} to list`}
                items={toBuy.map(({ name, amount }) => ({ name, ...amount }))}
              />
            )
          }
        >
          {needs.toBuy.length > 0 ? (
            <RowList>
              {needs.toBuy.map((need) => (
                <Need
                  key={need.name}
                  need={need}
                  locale={household.locale}
                  isListed={listed.has(need.name.toLowerCase())}
                />
              ))}
            </RowList>
          ) : (
            <p className="text-muted-foreground">You have everything these meals need.</p>
          )}
          {needs.toCheck.length > 0 && (
            <p className="max-w-prose pt-4 text-sm text-muted-foreground">
              Check there&apos;s enough {list.format(needs.toCheck.map(({ name }) => name.toLowerCase()))}.
              The recipes measure {needs.toCheck.length === 1 ? "it" : "them"} another way than your kitchen
              does.
            </p>
          )}
        </Shelf>
      )}
    </>
  );
}

function WeekLink({ week, children }: { week: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="secondary">
      <Link href={`/meal-planner?week=${week}` as Route}>{children}</Link>
    </Button>
  );
}

function Need({ need, locale, isListed }: { need: PlannedNeed; locale: string; isListed: boolean }) {
  return (
    <li className="flex items-baseline justify-between gap-6 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium break-words">{need.name}</p>
        <p className="text-sm break-words text-muted-foreground">For {list.format(need.meals)}</p>
      </div>
      <p className="shrink-0 text-right text-sm text-muted-foreground">
        {need.amount && (
          <span className="block text-foreground figures">
            {formatQuantity(need.amount.quantity, need.amount.unit, locale)}
          </span>
        )}
        {isListed && "On a list already"}
      </p>
    </li>
  );
}
