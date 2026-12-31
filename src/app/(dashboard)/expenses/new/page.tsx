import type { Metadata } from "next";
import { PurchaseForm } from "@/components/expenses/purchase-form";
import { MoneyHidden } from "@/components/household/money-hidden";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { PageHeader } from "@/components/layout/page";
import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories } from "@/services/inventory/grocery-settings-service";
import { listKnownProducts } from "@/services/inventory/inventory-service";
import { listStoreNames } from "@/services/purchases/purchase-service";

export const metadata: Metadata = { title: "Record a purchase" };

export default async function RecordPurchasePage() {
  const household = await requireHousehold();
  if (!canSeeMoney(household)) return <MoneyHidden title="Record a purchase" household={household} />;
  if (!canChangeGroceries(household.role)) {
    return (
      <PageHeader
        title="Record a purchase"
        description="Viewers can't record purchases. An administrator can change your role."
      />
    );
  }
  const [categories, products, stores] = await Promise.all([
    listCategories(household.id),
    listKnownProducts(household.id),
    listStoreNames(household.id),
  ]);
  return (
    <>
      <PageHeader
        title="Record a purchase"
        description="For the money only. It adds nothing to your inventory."
      />
      <InventoryProvider {...inventorySettings(household, [])}>
        <PurchaseForm
          householdId={household.id}
          products={products.map(({ id, name, categoryId }) => ({ id, name, categoryId }))}
          categories={categories.map(({ id, name }) => ({ id, name }))}
          stores={stores}
          today={todayIn(household.timezone)}
        />
      </InventoryProvider>
    </>
  );
}
