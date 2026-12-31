import {
  CalendarDays,
  ChefHat,
  House,
  type LucideIcon,
  Refrigerator,
  Settings,
  ShoppingBasket,
  Users,
  Wallet,
} from "lucide-react";
import type { Route } from "next";

export interface Module {
  href: Route;
  label: string;
  /** For the bottom bar, where there is room for one short word. */
  shortLabel: string;
  icon: LucideIcon;
  /** Set until the module is built. Its page then says what is coming instead of pretending to work. */
  planned?: { summary: string; features: readonly string[] };
}

export const MODULES = {
  dashboard: { href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: House },
  inventory: {
    href: "/inventory",
    label: "Inventory",
    shortLabel: "Inventory",
    icon: Refrigerator,
    planned: {
      summary: "Everything in the fridge, freezer and pantry, with dates",
      features: [
        "Keep each purchase separate, so older milk is used before newer milk",
        "See what is running low and what needs using soon",
        "Use, move or throw out part of an item, with a history of every change",
      ],
    },
  },
  shopping: {
    href: "/shopping",
    label: "Shopping lists",
    shortLabel: "Shopping",
    icon: ShoppingBasket,
    planned: {
      summary: "Lists the whole household can add to and tick off",
      features: [
        "Share several lists, grouped by category",
        "Add what is running low in one step",
        "Put what you bought straight into the inventory",
      ],
    },
  },
  kitchenAssistant: {
    href: "/kitchen-assistant",
    label: "Kitchen Assistant",
    shortLabel: "Kitchen",
    icon: ChefHat,
    planned: {
      summary: "Recipes matched to what you have, what expires next and what you can't eat",
      features: [
        "See what you can cook now, and what is one or two ingredients away",
        "Use up food before it expires",
        "Allergies always rule a recipe out, and missing allergen details are pointed out",
      ],
    },
  },
  mealPlanner: {
    href: "/meal-planner",
    label: "Meal planner",
    shortLabel: "Planner",
    icon: CalendarDays,
    planned: {
      summary: "The week's meals, and the shopping they need",
      features: [
        "Plan breakfast, lunch, dinner and snacks for the week",
        "Turn a plan into a shopping list of what is missing",
        "Take ingredients out of the inventory once a meal is made",
      ],
    },
  },
  expenses: {
    href: "/expenses",
    label: "Expenses",
    shortLabel: "Expenses",
    icon: Wallet,
    planned: {
      summary: "What the household spends on groceries, against a monthly budget",
      features: [
        "Record purchases with taxes and discounts",
        "Compare spending by store, category and month",
        "Set a monthly budget and see what is left",
      ],
    },
  },
  household: { href: "/household", label: "Household", shortLabel: "Household", icon: Users },
  settings: { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
} as const satisfies Record<string, Module>;

export const SIDEBAR_MODULES: readonly Module[] = Object.values(MODULES);
export const BOTTOM_BAR_MODULES: readonly Module[] = [
  MODULES.dashboard,
  MODULES.inventory,
  MODULES.shopping,
  MODULES.kitchenAssistant,
];
/** Behind "More" on phones: everything the bottom bar has no room for. */
export const OVERFLOW_MODULES = SIDEBAR_MODULES.filter((module) => !BOTTOM_BAR_MODULES.includes(module));
export const PLANNED_MODULES = SIDEBAR_MODULES.filter((module) => module.planned);

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
