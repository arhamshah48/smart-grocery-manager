import type { Metadata } from "next";
import { AddGroceriesForm } from "@/components/inventory/add-groceries-form";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { PageHeader } from "@/components/layout/page";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { listKnownProducts } from "@/services/inventory/inventory-service";

export const metadata: Metadata = { title: "Add groceries" };

export default async function AddGroceriesPage({ searchParams }: PageProps<"/inventory/new">) {
  const household = await requireHousehold();
  if (!canChangeGroceries(household.role)) {
    return (
      <PageHeader
        title="Add groceries"
        description="Viewers can't add groceries. An administrator can change your role."
      />
    );
  }

  const [{ product: productId }, categories, places, products] = await Promise.all([
    searchParams,
    listCategories(household.id),
    listPlaces(household.id),
    listKnownProducts(household.id),
  ]);

  return (
    <>
      <PageHeader title="Add groceries" description="One purchase at a time, so each keeps its own date." />
      <InventoryProvider
        places={places.map(({ id, name }) => ({ id, name }))}
        locale={household.locale}
        measurementSystem={household.measurementSystem}
        currencyCode={household.currencyCode}
        canChange
      >
        <AddGroceriesForm
          key={String(productId)}
          householdId={household.id}
          categories={categories}
          products={products}
          product={products.find(({ id }) => id === productId)}
          today={todayIn(household.timezone)}
        />
      </InventoryProvider>
    </>
  );
}
