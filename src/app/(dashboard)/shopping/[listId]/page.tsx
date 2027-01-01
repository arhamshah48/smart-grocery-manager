import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { Shelf } from "@/components/layout/page";
import { AddItems } from "@/components/shopping/add-items";
import { ListItems } from "@/components/shopping/list-items";
import { ShoppingHeader } from "@/components/shopping/shopping-header";
import { Suggestions } from "@/components/shopping/suggestions";
import { PriceCityForm } from "@/components/settings/price-city-form";
import { priceCitiesIn, priceCityOf } from "@/constants/price-cities";
import { canChangeGroceries, canManageHousehold } from "@/lib/permissions/roles";
import { idSchema } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories } from "@/services/inventory/grocery-settings-service";
import { listKnownProducts } from "@/services/inventory/inventory-service";
import { listPriceAlerts } from "@/services/prices/price-alert-service";
import { getDisplayName } from "@/services/profiles/profile-service";
import {
  listShoppingItems,
  listShoppingLists,
  listWanted,
  suggestItems,
} from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Shopping list" };

export default async function ShoppingListPage({ params }: PageProps<"/shopping/[listId]">) {
  const listId = idSchema.safeParse((await params).listId);
  if (!listId.success) notFound();
  const [user, household] = await Promise.all([requireUser(), requireHousehold()]);
  const canChange = canChangeGroceries(household.role);
  const [lists, items, categories, wanted, products, myName, alerts] = await Promise.all([
    listShoppingLists(household.id),
    listShoppingItems(household.id, listId.data),
    listCategories(household.id),
    listWanted(household),
    listKnownProducts(household.id),
    getDisplayName(user.id),
    listPriceAlerts(household),
  ]);
  const list = lists.find(({ id }) => id === listId.data);
  if (!list) notFound();
  const priceCity = priceCityOf(household);
  const priceCities = priceCitiesIn(household.countryCode);
  const canOfferPrices =
    !priceCity && priceCities.length > 0 && list.toBuy > 0 && canManageHousehold(household.role);
  const suggestions = canChange ? await suggestItems(household.id, wanted) : undefined;

  return (
    <InventoryProvider {...inventorySettings(household, [])}>
      <ShoppingHeader
        lists={lists}
        canChange={canChange}
        hasPrices={Boolean(priceCity)}
        description={list.toBuy === 0 ? "Nothing left to buy" : `${list.toBuy} to buy on ${list.name}`}
      />
      {canChange && (
        <Shelf title="Add">
          {/* Starts empty on every list. */}
          <AddItems key={list.id} list={list} products={products.map(({ name }) => ({ name }))} />
        </Shelf>
      )}
      {items.length === 0 && (
        <Shelf title={list.name}>
          <p className="max-w-prose text-muted-foreground">
            {canChange
              ? "Nothing on this list. Write down what you need above, then tick things off in the store."
              : "Nothing on this list."}
          </p>
        </Shelf>
      )}
      <ListItems
        key={`items-${list.id}`}
        list={list}
        items={items}
        categories={categories.map(({ id, name }) => ({ id, name }))}
        myName={myName}
        priceCity={priceCity}
        householdId={household.id}
        alerts={alerts.map(({ id, name }) => ({ id, name }))}
      />
      {canOfferPrices && (
        <Shelf title="Store prices" description="See where each thing costs the least.">
          <PriceCityForm householdId={household.id} cities={priceCities} />
        </Shelf>
      )}
      {suggestions && <Suggestions list={list} suggestions={suggestions} />}
    </InventoryProvider>
  );
}
