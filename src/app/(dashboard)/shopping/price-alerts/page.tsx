import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { Shelf } from "@/components/layout/page";
import { PriceAlerts } from "@/components/shopping/price-alerts";
import { ShoppingHeader } from "@/components/shopping/shopping-header";
import { Source } from "@/components/shopping/store-prices";
import { priceCityOf } from "@/constants/price-cities";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { requireHousehold } from "@/services/households/household-service";
import { listPriceAlerts } from "@/services/prices/price-alert-service";
import { listShoppingLists } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Price alerts" };

export default async function PriceAlertsPage() {
  const household = await requireHousehold();
  const city = priceCityOf(household);
  if (!city) redirect("/shopping");
  const [lists, alerts] = await Promise.all([listShoppingLists(household.id), listPriceAlerts(household)]);
  const canChange = canChangeGroceries(household.role);
  return (
    <InventoryProvider {...inventorySettings(household, [])}>
      <ShoppingHeader lists={lists} canChange={canChange} hasPrices />
      <Shelf
        title="Price alerts"
        count={alerts.length || undefined}
        description={`Cheapest price in ${city}. Everyone in the household gets the alerts.`}
      >
        <div className="grid grid-cols-1 gap-5">
          <PriceAlerts
            householdId={household.id}
            alerts={alerts}
            canChange={canChange}
            locale={household.locale}
            today={todayIn(household.timezone)}
          />
          <p className="max-w-prose text-sm text-muted-foreground">
            We look once a day, when someone opens the app, and tell you about drops of 5% or more for the
            same amount. <Source />
          </p>
        </div>
      </Shelf>
    </InventoryProvider>
  );
}
