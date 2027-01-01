import { formatQuantity, type MeasurementUnit } from "@/constants/units";
import { describePrice, type PriceDrop, type WatchedOffer } from "@/lib/prices/watch";
import { compareWithBudget } from "@/lib/utilities/budget";
import { addDays, describeDaysLeft, describePackageDate } from "@/lib/utilities/calendar";

export type NotificationKind = "date" | "low" | "budget" | "meal" | "price";

export interface Notification {
  /** Names it, so someone can mark it as read. It changes when there is something new to say. */
  key: string;
  kind: NotificationKind;
  title: string;
  detail: string;
  href: string;
}

interface Facts {
  today: string;
  locale: string;
  items: {
    id: string;
    productId: string;
    productName: string;
    locationName: string;
    freshness: string;
    dateType: "none" | "best_before" | "expiry";
    useByDate: string | null;
    daysLeft: number | null;
  }[];
  low: { id: string; name: string; quantity: number; defaultUnit: MeasurementUnit }[];
  /** Left out for people who aren't shown what things cost. */
  budget?: { spent: number; amount: number };
  meals: { title: string; isCooked: boolean }[];
  prices: { id: string; name: string; latest?: WatchedOffer; drop?: PriceDrop }[];
}

const list = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * Works out what is worth saying from how things are now. Nothing is stored, so a notification
 * about a carton goes away when the carton does.
 */
export function buildNotifications({
  today,
  locale,
  items,
  low,
  budget,
  meals,
  prices,
}: Facts): Notification[] {
  return [
    ...describeBudget(budget, today),
    ...describeMeals(meals, today),
    ...describeDrops(prices, today, locale),
    ...items.map((item): Notification => ({
      // Said again each time it gets closer: soon, urgent, today, past.
      key: `batch:${item.id}:${item.freshness}`,
      kind: "date",
      title: `${item.productName}: ${describeDaysLeft(item.daysLeft ?? 0).toLowerCase()}`,
      detail: `${describePackageDate({ dateType: item.dateType, date: item.useByDate, daysLeft: item.daysLeft }, { locale, today })}, ${item.locationName}`,
      href: `/inventory/${item.productId}`,
    })),
    ...low.map((product): Notification => {
      const isOut = product.quantity <= 0;
      return {
        // With the month, so a product that runs low again is mentioned again.
        key: `low:${product.id}:${isOut ? "out" : "low"}:${today.slice(0, 7)}`,
        kind: "low",
        title: isOut ? `${product.name}: none left` : `${product.name}: running low`,
        detail: isOut
          ? "You wanted to keep some of this"
          : `${formatQuantity(product.quantity, product.defaultUnit, locale)} left`,
        href: `/inventory/${product.id}`,
      };
    }),
  ];
}

const WARN_AT = 80;

/** Without amounts, because a notification can be read over someone's shoulder. */
function describeBudget(budget: Facts["budget"], today: string): Notification[] {
  if (!budget || budget.amount <= 0) return [];
  const { percent, left } = compareWithBudget(budget.spent, budget.amount);
  if (percent < WARN_AT) return [];
  const isOver = left < 0;
  return [
    {
      key: `budget:${today.slice(0, 7)}:${percent >= 100 ? 100 : WARN_AT}`,
      kind: "budget",
      title: isOver ? "Over this month's budget" : `${percent}% of this month's budget is spent`,
      detail: "See where it went",
      href: "/expenses",
    },
  ];
}

function describeMeals(meals: Facts["meals"], today: string): Notification[] {
  const names = meals.filter(({ isCooked }) => !isCooked).map(({ title }) => title);
  if (names.length === 0) return [];
  return [
    {
      key: `meals:${today}`,
      kind: "meal",
      title: "Planned for today",
      detail: list.format(names),
      href: "/meal-planner",
    },
  ];
}

/** An old drop is just the price by now. */
const DROP_IS_NEWS_FOR_DAYS = 14;

function describeDrops(prices: Facts["prices"], today: string, locale: string): Notification[] {
  const oldest = addDays(today, -DROP_IS_NEWS_FOR_DAYS);
  return prices.flatMap(({ id, name, latest, drop }): Notification[] =>
    latest && drop && drop.on >= oldest
      ? [
          {
            key: `price:${id}:${drop.on}`,
            kind: "price",
            title: `${name}: ${drop.percent}% cheaper`,
            detail: `${describePrice(latest, latest.currencyCode, locale)} at ${latest.store}`,
            href: "/shopping/price-alerts",
          },
        ]
      : [],
  );
}
