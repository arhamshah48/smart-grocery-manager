import type { Metadata } from "next";
import Link from "next/link";
import { BudgetMeter } from "@/components/expenses/budget-meter";
import { ActivityList } from "@/components/household/activity-list";
import { InviteDialog } from "@/components/household/invite-dialog";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { ItemRow } from "@/components/inventory/item-row";
import { ProductRow } from "@/components/inventory/product-row";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { RecipeRow } from "@/components/recipes/recipe-card";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MEAL_TYPES } from "@/constants/ingredients";
import { canChangeGroceries, canManageHousehold, canSeeMoney, ROLE_LABELS } from "@/lib/permissions/roles";
import { groupRecipes } from "@/lib/recipes/match";
import type { PlannedMeal } from "@/lib/planner/types";
import { addDays, daysLeftInMonth, formatWeekday, monthOf, todayIn } from "@/lib/utilities/calendar";
import { formatDay } from "@/lib/utilities/dates";
import { formatMoney } from "@/lib/utilities/money";
import { listActivity } from "@/services/activity/activity-service";
import { type Household, requireHousehold } from "@/services/households/household-service";
import { listMembers } from "@/services/households/member-service";
import { listPlaces } from "@/services/inventory/grocery-settings-service";
import { listItemsToUse, listStock } from "@/services/inventory/inventory-service";
import { listMeals } from "@/services/planner/meal-service";
import { getMonthTotal } from "@/services/purchases/spending-service";
import { matchKitchen } from "@/services/recipes/recipe-service";
import { listShoppingLists, listWanted, type ShoppingList } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Dashboard" };

const ROWS = 5;

export default async function DashboardPage() {
  const household = await requireHousehold();
  const now = new Date();
  const today = todayIn(household.timezone, now);
  const [members, activity, places, toUse, low, lists, wanted, kitchen, meals] = await Promise.all([
    listMembers(household.id),
    listActivity(household, { limit: ROWS }),
    listPlaces(household.id),
    listItemsToUse(household.id, ROWS),
    listStock(household.id, { only: "low", limit: ROWS }),
    listShoppingLists(household.id),
    listWanted(household),
    matchKitchen(household.id),
    listMeals(household.id, today, addDays(today, 6)),
  ]);
  const { now: ready, soon, almost } = groupRecipes(kitchen.matches, kitchen.rules.cuisines);
  // What uses food up comes first, as long as there is little to buy for it.
  const ideas = !kitchen.kind ? [] : [...new Set([...soon, ...ready, ...almost])].slice(0, 3);
  const isAlone = members.length === 1;
  const inStock = places.reduce((total, { itemCount }) => total + itemCount, 0);
  const canChange = canChangeGroceries(household.role);

  return (
    <>
      <PageHeader
        title={formatDay(now, household)}
        description={household.name}
        action={
          canChange && (
            <Button asChild>
              <Link href="/inventory/new">Add groceries</Link>
            </Button>
          )
        }
      />
      {inStock === 0 && low.total === 0 ? (
        <Shelf title="Inventory">
          <p className="max-w-prose text-muted-foreground">
            {canChange
              ? "Nothing here yet. Add what's in the fridge first, and you'll see what to use next."
              : "Nothing here yet. When someone adds groceries, you'll see what to use next."}
          </p>
        </Shelf>
      ) : (
        <InventoryProvider {...inventorySettings(household, places)}>
          <Shelf
            title="Use soon"
            action={toUse.total > ROWS && <SeeAll href="/inventory?show=soon" total={toUse.total} />}
          >
            {toUse.items.length > 0 ? (
              <RowList>
                {toUse.items.map((item) => (
                  <ItemRow key={item.id} item={item} locale={household.locale} today={today} showPlace />
                ))}
              </RowList>
            ) : (
              <p className="text-muted-foreground">
                Nothing has a date in the next {household.soonDays} days.
              </p>
            )}
          </Shelf>
          <Shelf
            title="Running low"
            action={low.total > ROWS && <SeeAll href="/inventory?show=low" total={low.total} />}
          >
            {low.products.length > 0 ? (
              <RowList>
                {low.products.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    locale={household.locale}
                    canChange={canChange}
                    lists={lists}
                    wanted={wanted}
                  />
                ))}
              </RowList>
            ) : (
              <p className="max-w-prose text-muted-foreground">
                Nothing is under the amount you set for it. Open a product to choose one.
              </p>
            )}
          </Shelf>
          <Shelf title="In stock" count={inStock}>
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
              {places
                .filter(({ itemCount }) => itemCount > 0)
                .map(({ id, name, itemCount }) => (
                  <li key={id}>
                    <Link href={`/inventory?place=${id}`} className="group flex items-baseline gap-2">
                      <span className="text-lg font-semibold figures">{itemCount}</span>
                      <span className="group-hover:underline group-hover:underline-offset-4">{name}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </Shelf>
        </InventoryProvider>
      )}
      <Shelf
        title="Planned meals"
        action={
          <Button asChild variant="link" size="inline">
            <Link href="/meal-planner">See the week</Link>
          </Button>
        }
      >
        <NextMeals meals={meals} today={today} locale={household.locale} canChange={canChange} />
      </Shelf>
      {!kitchen.kind && canChange && (
        <Shelf title="Ideas for cooking">
          <p className="max-w-prose text-muted-foreground">
            <Link href="/kitchen-assistant" className="text-foreground underline underline-offset-4">
              Choose Vegetarian or Pure Jain
            </Link>{" "}
            to see recipes that use what you have.
          </p>
        </Shelf>
      )}
      {ideas.length > 0 && (
        <Shelf
          title="Ideas for cooking"
          action={
            <Button asChild variant="link" size="inline">
              <Link href="/kitchen-assistant">See all recipes</Link>
            </Button>
          }
        >
          <RowList>
            {ideas.map((match) => (
              <RecipeRow key={match.recipe.id} match={match} />
            ))}
          </RowList>
        </Shelf>
      )}
      <Shelf title="Shopping lists">
        <ShoppingSummary lists={lists} wanted={wanted} canChange={canChange} />
      </Shelf>
      {canSeeMoney(household) && <SpendingShelf household={household} today={today} />}
      <Shelf
        title="Recent activity"
        action={
          activity.hasMore && (
            <Button asChild variant="link" size="inline">
              <Link href="/household/activity">See all activity</Link>
            </Button>
          )
        }
      >
        <ActivityList entries={activity.entries} regional={household} />
      </Shelf>
      <Shelf
        title="People"
        action={
          <Button asChild variant="link" size="inline">
            <Link href="/household">{canManageHousehold(household.role) ? "Manage" : "View household"}</Link>
          </Button>
        }
      >
        <ul className="flex flex-wrap gap-x-8 gap-y-4">
          {members.map(({ id, name, role }) => (
            <li key={id} className="flex min-w-0 items-center gap-3">
              <Avatar name={name} className="size-9" />
              <span className="grid min-w-0">
                <span className="truncate font-medium">{name}</span>
                <span className="text-sm text-muted-foreground">{ROLE_LABELS[role]}</span>
              </span>
            </li>
          ))}
        </ul>
        {isAlone && canManageHousehold(household.role) && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-container bg-accent px-5 py-4 text-accent-foreground">
            <p>You&apos;re the only one here. Invite the people you share a kitchen with.</p>
            <InviteDialog householdId={household.id} myRole={household.role} />
          </div>
        )}
      </Shelf>
    </>
  );
}

function NextMeals({
  meals,
  today,
  locale,
  canChange,
}: {
  meals: PlannedMeal[];
  today: string;
  locale: string;
  canChange: boolean;
}) {
  const next = meals.filter(({ isCooked }) => !isCooked).slice(0, ROWS);
  if (next.length === 0) {
    return (
      <p className="max-w-prose text-muted-foreground">
        Nothing planned for the next seven days.{" "}
        {canChange && (
          <Link href="/meal-planner" className="text-primary underline underline-offset-4">
            Plan a meal
          </Link>
        )}
      </p>
    );
  }
  return (
    <RowList>
      {next.map(({ id, title, day, mealType }) => (
        <li
          key={id}
          className="relative flex items-baseline justify-between gap-6 px-4 py-3 hover:bg-muted/50"
        >
          <Link
            href={`/meal-planner?week=${day}`}
            className="min-w-0 font-medium break-words after:absolute after:inset-0"
          >
            {title}
          </Link>
          <p className="shrink-0 text-sm text-muted-foreground">
            {day === today ? "Today" : formatWeekday(day, locale, "short")},{" "}
            {MEAL_TYPES[mealType].toLowerCase()}
          </p>
        </li>
      ))}
    </RowList>
  );
}

/** The lists with something left to buy, and the first few things on each. */
function ShoppingSummary({
  lists,
  wanted,
  canChange,
}: {
  lists: ShoppingList[];
  wanted: { listId: string; name: string; boughtOn: string | null }[];
  canChange: boolean;
}) {
  const inUse = lists.filter(({ toBuy, inBasket }) => toBuy + inBasket > 0);
  if (inUse.length === 0) {
    return (
      <p className="max-w-prose text-muted-foreground">
        Nothing to buy.{" "}
        {canChange && (
          <Link href="/shopping" className="text-primary underline underline-offset-4">
            Write a list
          </Link>
        )}
      </p>
    );
  }
  return (
    <RowList>
      {inUse.map(({ id, name, toBuy, inBasket }) => {
        const names = wanted.filter((item) => item.listId === id && !item.boughtOn).map((item) => item.name);
        const more = names.length - 4;
        return (
          <li
            key={id}
            className="relative flex items-center justify-between gap-6 px-4 py-3 hover:bg-muted/50"
          >
            <div className="min-w-0">
              <Link href={`/shopping/${id}`} className="font-medium break-words after:absolute after:inset-0">
                {name}
              </Link>
              <p className="text-sm break-words text-muted-foreground">
                {names.length === 0
                  ? "Everything is in the basket"
                  : `${names.slice(0, 4).join(", ")}${more > 0 ? ` and ${more} more` : ""}`}
              </p>
            </div>
            <p className="shrink-0 text-sm text-muted-foreground figures">
              {toBuy > 0 ? `${toBuy} to buy` : `${inBasket} to put away`}
            </p>
          </li>
        );
      })}
    </RowList>
  );
}

async function SpendingShelf({ household, today }: { household: Household; today: string }) {
  const { spent, budget } = await getMonthTotal(household, monthOf(today));
  const { currencyCode, locale } = household;
  return (
    <Shelf
      title="Spent this month"
      action={
        <Button asChild variant="link" size="inline">
          <Link href="/expenses">See expenses</Link>
        </Button>
      }
    >
      <div className="grid gap-3">
        <p className="text-xl font-semibold figures">{formatMoney(spent, currencyCode, locale)}</p>
        {budget !== null && (
          <BudgetMeter
            spent={spent}
            budget={budget}
            currencyCode={currencyCode}
            locale={locale}
            daysLeft={daysLeftInMonth(today)}
          />
        )}
      </div>
    </Shelf>
  );
}

function SeeAll({ href, total }: { href: "/inventory?show=soon" | "/inventory?show=low"; total: number }) {
  return (
    <Button asChild variant="link" size="inline">
      <Link href={href}>See all {total}</Link>
    </Button>
  );
}
