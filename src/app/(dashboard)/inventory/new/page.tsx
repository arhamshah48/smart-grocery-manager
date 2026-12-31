import type { Metadata } from "next";
import { AddGroceriesForm } from "@/components/inventory/add-groceries-form";
import { AddGroceriesHeader } from "@/components/inventory/add-groceries-header";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { UsualGroceries } from "@/components/inventory/usual-groceries";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { listKnownProducts, pickUsual } from "@/services/inventory/inventory-service";

export const metadata: Metadata = { title: "Add groceries" };

export default async function AddGroceriesPage({ searchParams }: PageProps<"/inventory/new">) {
  const household = await requireHousehold();
  const canChange = canChangeGroceries(household.role);
  const header = (
    <AddGroceriesHeader
      canChange={canChange}
      description="One purchase at a time, so each keeps its own date."
    />
  );
  if (!canChange) return header;

  const [{ product: productId }, categories, places, products] = await Promise.all([
    searchParams,
    listCategories(household.id),
    listPlaces(household.id),
    listKnownProducts(household.id),
  ]);
  const product = products.find(({ id }) => id === productId);
  const usual = product ? [] : pickUsual(products);
  const today = todayIn(household.timezone);

  return (
    <>
      {header}
      <InventoryProvider
        places={places.map(({ id, name }) => ({ id, name }))}
        locale={household.locale}
        measurementSystem={household.measurementSystem}
        currencyCode={household.currencyCode}
        canChange
      >
        {usual.length > 0 && <UsualGroceries householdId={household.id} products={usual} today={today} />}
        <AddGroceriesForm
          key={String(productId)}
          householdId={household.id}
          categories={categories}
          products={products}
          product={product}
          today={today}
        />
      </InventoryProvider>
    </>
  );
}
