import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page";
import { TabNav } from "@/components/layout/tab-nav";
import { Button } from "@/components/ui/button";
import { KITCHENS } from "@/constants/ingredients";
import { kitchenOf, NO_FOOD_RULES } from "@/lib/recipes/types";
import { requireHousehold } from "@/services/households/household-service";
import { getFoodRules } from "@/services/recipes/recipe-service";

const TABS: { href: Route; label: string }[] = [
  { href: "/kitchen-assistant", label: "Recipes" },
  { href: "/kitchen-assistant/ask", label: "Ask" },
];

export default async function KitchenAssistantLayout({ children }: { children: ReactNode }) {
  const household = await requireHousehold();
  const kitchen = kitchenOf((await getFoodRules(household.id)) ?? NO_FOOD_RULES);
  return (
    <>
      <PageHeader
        title="Kitchen Assistant"
        description={kitchen && `${KITCHENS[kitchen].label} recipes`}
        action={
          <Button asChild variant="secondary">
            <Link href="/settings/food">What we eat</Link>
          </Button>
        }
      />
      <TabNav label="Kitchen Assistant" tabs={TABS} />
      {children}
    </>
  );
}
