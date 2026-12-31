import type { Metadata } from "next";
import { AddGroceriesHeader } from "@/components/inventory/add-groceries-header";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { ScanGroceries } from "@/components/inventory/scan-groceries";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { listKnownProducts } from "@/services/inventory/inventory-service";

export const metadata: Metadata = { title: "Scan a barcode" };

export default async function ScanPage() {
  const household = await requireHousehold();
  const header = (
    <AddGroceriesHeader household={household} description="Scan it, check it, and on to the next one." />
  );
  if (!canChangeGroceries(household.role)) return header;

  const [categories, places, products] = await Promise.all([
    listCategories(household.id),
    listPlaces(household.id),
    listKnownProducts(household.id),
  ]);
  return (
    <>
      {header}
      <InventoryProvider {...inventorySettings(household, places)}>
        <ScanGroceries
          householdId={household.id}
          categories={categories}
          products={products}
          today={todayIn(household.timezone)}
        />
      </InventoryProvider>
    </>
  );
}
