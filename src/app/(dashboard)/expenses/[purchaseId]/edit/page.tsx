import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PurchaseForm } from "@/components/expenses/purchase-form";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { PageHeader } from "@/components/layout/page";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { idSchema } from "@/lib/validation/households";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories } from "@/services/inventory/grocery-settings-service";
import { listKnownProducts } from "@/services/inventory/inventory-service";
import { findPurchase, listStoreNames } from "@/services/purchases/purchase-service";

export const metadata: Metadata = { title: "Edit purchase" };

export default async function EditPurchasePage({ params }: PageProps<"/expenses/[purchaseId]/edit">) {
  const purchaseId = idSchema.safeParse((await params).purchaseId);
  if (!purchaseId.success) notFound();
  const household = await requireHousehold();
  if (!canChangeGroceries(household.role)) notFound();
  const [purchase, categories, products, stores] = await Promise.all([
    findPurchase(household.id, purchaseId.data),
    listCategories(household.id),
    listKnownProducts(household.id),
    listStoreNames(household.id),
  ]);
  if (!purchase) notFound();
  return (
    <>
      <PageHeader
        title={`Edit ${purchase.storeName ?? "purchase"}`}
        description="A new price also changes the price kept with the groceries. Their amounts stay as they are."
      />
      {/* A purchase keeps the currency it was paid in. */}
      <InventoryProvider {...inventorySettings(household, [])} currencyCode={purchase.currencyCode}>
        <PurchaseForm
          householdId={household.id}
          purchase={purchase}
          products={products.map(({ id, name, categoryId }) => ({ id, name, categoryId }))}
          categories={categories.map(({ id, name }) => ({ id, name }))}
          stores={stores}
          today={todayIn(household.timezone)}
        />
      </InventoryProvider>
    </>
  );
}
