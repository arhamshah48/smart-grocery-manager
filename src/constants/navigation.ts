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
}

export const MODULES = {
  dashboard: { href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: House },
  inventory: {
    href: "/inventory",
    label: "Inventory",
    shortLabel: "Inventory",
    icon: Refrigerator,
  },
  shopping: {
    href: "/shopping",
    label: "Shopping lists",
    shortLabel: "Shopping",
    icon: ShoppingBasket,
  },
  kitchenAssistant: {
    href: "/kitchen-assistant",
    label: "Kitchen Assistant",
    shortLabel: "Kitchen",
    icon: ChefHat,
  },
  mealPlanner: {
    href: "/meal-planner",
    label: "Meal planner",
    shortLabel: "Planner",
    icon: CalendarDays,
  },
  expenses: { href: "/expenses", label: "Expenses", shortLabel: "Expenses", icon: Wallet },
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

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
