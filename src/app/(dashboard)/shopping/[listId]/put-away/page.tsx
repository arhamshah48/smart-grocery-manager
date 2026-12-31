import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { PageHeader, Shelf } from "@/components/layout/page";
import { PutAwayForm } from "@/components/shopping/put-away-form";
import { Button } from "@/components/ui/button";
import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
import { formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { idSchema } from "@/lib/validation/households";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { listAddedAlready, listKnownProducts } from "@/services/inventory/inventory-service";
import { findRecentPurchase, listStoreNames } from "@/services/purchases/purchase-service";
import { preparePutAway } from "@/services/shopping/prepare-put-away";
import { listShoppingItems, listShoppingLists } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Put away" };

export default async function PutAwayPage({ params }: PageProps<"/shopping/[listId]/put-away">) {
  const listId = idSchema.safeParse((await params).listId);
  if (!listId.success) notFound();
  const household = await requireHousehold();
  if (!canChangeGroceries(household.role)) notFound();
  const [lists, items] = await Promise.all([
    listShoppingLists(household.id),
    listShoppingItems(household.id, listId.data),
  ]);
  const list = lists.find(({ id }) => id === listId.data);
  if (!list) notFound();
  const basket = items.filter(({ boughtAt }) => boughtAt);
  if (basket.length === 0) {
    return (
      <>
        <PageHeader title="Put away" />
        <Shelf title="In the basket">
          <p className="mb-4 max-w-prose text-muted-foreground">
            Nothing is ticked off on {list.name}. Tick things off as you buy them, and then put them away
            here.
          </p>
          <Button asChild>
            <Link href={`/shopping/${list.id}`}>Back to {list.name}</Link>
          </Button>
        </Shelf>
      </>
    );
  }

  const today = todayIn(household.timezone);
  const showsMoney = canSeeMoney(household);
  const [categories, places, products, addedAlready, stores, recent] = await Promise.all([
    listCategories(household.id),
    listPlaces(household.id),
    listKnownProducts(household.id),
    listAddedAlready(household.id),
    showsMoney ? listStoreNames(household.id) : [],
    showsMoney ? findRecentPurchase(household.id, today) : undefined,
  ]);
  const lines = await preparePutAway(household.id, basket, { products, addedAlready, today });

  return (
    <>
      <PageHeader
        title="Put away"
        description={`What you ticked off on ${list.name}. Nothing is saved until you say so.`}
      />
      {recent ? (
        <Note>
          A purchase{recent.storeName && ` from ${recent.storeName}`} on{" "}
          {formatCalendarDate(recent.purchasedOn, { locale: household.locale, today })} is{" "}
          <Link href={`/expenses/${recent.id}`} className="underline underline-offset-4">
            already saved
          </Link>
          . If these were part of it, leave the total empty, so the money isn&apos;t counted twice.
        </Note>
      ) : (
        showsMoney && (
          <Note>
            If you kept the receipt,{" "}
            <Link href="/inventory/receipts" className="underline underline-offset-4">
              add a photo of it
            </Link>{" "}
            instead. It has the prices, and saving it takes these off the list too.
          </Note>
        )
      )}
      <InventoryProvider {...inventorySettings(household, places)}>
        <PutAwayForm
          list={{ id: list.id, name: list.name }}
          lines={lines}
          products={products}
          categories={categories}
          stores={stores}
          addedAlready={addedAlready}
          today={today}
        />
      </InventoryProvider>
    </>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-7 max-w-prose rounded-control border border-border bg-canvas px-4 py-3 text-sm">
      {children}
    </p>
  );
}
