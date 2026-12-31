import type { Metadata } from "next";
import Link from "next/link";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { InventoryFilters } from "@/components/inventory/inventory-filters";
import { ItemRow } from "@/components/inventory/item-row";
import { ProductRow } from "@/components/inventory/product-row";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { inventoryPath } from "@/lib/utilities/inventory-path";
import { type InventoryFilters as Filters, inventoryFiltersSchema } from "@/lib/validation/inventory";
import { type Household, requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces, type Place } from "@/services/inventory/grocery-settings-service";
import {
  INVENTORY_PAGE_SIZE,
  type InventoryItem,
  listItems,
  listStock,
  type ProductStock,
} from "@/services/inventory/inventory-service";
import { listShoppingLists, listWanted } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  const filters = inventoryFiltersSchema.parse(await searchParams);
  const household = await requireHousehold();
  const [categories, places] = await Promise.all([listCategories(household.id), listPlaces(household.id)]);
  const canChange = canChangeGroceries(household.role);
  const inStock = places.reduce((total, { itemCount }) => total + itemCount, 0);

  return (
    <>
      <PageHeader
        title="Inventory"
        description={inStock === 0 ? "Nothing in stock" : `${inStock} in stock`}
        action={
          canChange && (
            <Button asChild>
              <Link href="/inventory/new">Add groceries</Link>
            </Button>
          )
        }
      />
      <InventoryFilters
        filters={filters}
        categories={categories.map(({ id, name }) => ({ id, name }))}
        places={places.map(({ id, name }) => ({ id, name }))}
      />
      <InventoryProvider {...inventorySettings(household, places)}>
        {filters.show === "low" || filters.show === "out" ? (
          <ProductShelf household={household} filters={filters} only={filters.show} />
        ) : (
          <PlaceShelves household={household} filters={filters} places={places} />
        )}
      </InventoryProvider>
    </>
  );
}

function isFiltered({ q, category, place, show }: Filters): boolean {
  return Boolean(q || category || place || show !== "all");
}

async function PlaceShelves({
  household,
  filters,
  places,
}: {
  household: Household;
  filters: Filters;
  places: Place[];
}) {
  const filtered = isFiltered(filters);
  const [{ items, total }, usedUp] = await Promise.all([
    listItems(household.id, filters),
    // Only on the full list. With filters on, it would look like part of the answer.
    filtered || filters.page > 1 ? undefined : listStock(household.id, { only: "out" }),
  ]);
  const today = todayIn(household.timezone);
  const canChange = canChangeGroceries(household.role);

  if (items.length === 0 && filtered) return <NoMatches />;
  if (items.length === 0 && filters.page === 1 && !usedUp?.products.length) {
    return <NothingYet canChange={canChange} />;
  }

  const shelves = new Map<string, InventoryItem[]>();
  for (const item of items) {
    const shelf = shelves.get(item.locationId);
    if (shelf) shelf.push(item);
    else shelves.set(item.locationId, [item]);
  }

  return (
    <>
      {filtered && (
        <p role="status" className="pb-4 text-sm text-muted-foreground">
          {total === 1 ? "1 match" : `${total} matches`}
        </p>
      )}
      {[...shelves].map(([locationId, shelf]) => {
        const all = places.find(({ id }) => id === locationId)?.itemCount ?? shelf.length;
        return (
          <Shelf
            key={locationId}
            title={shelf[0]!.locationName}
            count={shelf.length < all ? `${shelf.length} of ${all}` : all}
          >
            <RowList>
              {shelf.map((item) => (
                <ItemRow key={item.id} item={item} locale={household.locale} today={today} />
              ))}
            </RowList>
          </Shelf>
        );
      })}
      {usedUp && usedUp.products.length > 0 && (
        <Shelf title="None left" description="Used up, but still on your list.">
          <RowList>
            <ProductRows household={household} products={usedUp.products} />
          </RowList>
        </Shelf>
      )}
      <Pages filters={filters} total={total} />
    </>
  );
}

async function ProductShelf({
  household,
  filters: { q, category },
  only,
}: {
  household: Household;
  filters: Filters;
  only: "low" | "out";
}) {
  const { products } = await listStock(household.id, { only, q, category });
  if (products.length === 0 && (q || category)) return <NoMatches />;
  if (products.length === 0) {
    return (
      <p className="max-w-prose border-t border-border pt-7 text-muted-foreground">
        {only === "low"
          ? "Nothing is running low. To be told about something, open it and set the amount that counts as low."
          : "Nothing on your list has run out."}
      </p>
    );
  }
  return (
    <Shelf title={only === "low" ? "Running low" : "None left"} count={products.length}>
      <RowList>
        <ProductRows household={household} products={products} />
      </RowList>
    </Shelf>
  );
}

async function ProductRows({ household, products }: { household: Household; products: ProductStock[] }) {
  const [lists, wanted] = await Promise.all([listShoppingLists(household.id), listWanted(household)]);
  return products.map((product) => (
    <ProductRow
      key={product.id}
      product={product}
      locale={household.locale}
      canChange={canChangeGroceries(household.role)}
      lists={lists}
      wanted={wanted}
    />
  ));
}

function Pages({ filters, total }: { filters: Filters; total: number }) {
  const { page } = filters;
  const hasMore = page * INVENTORY_PAGE_SIZE < total;
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Inventory pages" className="flex gap-2 border-t border-border pt-6">
      {page > 1 && (
        <Button asChild variant="secondary">
          <Link href={inventoryPath({ ...filters, page: page - 1 })}>Previous</Link>
        </Button>
      )}
      {hasMore && (
        <Button asChild variant="secondary">
          <Link href={inventoryPath({ ...filters, page: page + 1 })}>Next</Link>
        </Button>
      )}
    </nav>
  );
}

function NoMatches() {
  return (
    <p role="status" className="border-t border-border pt-7 text-muted-foreground">
      Nothing matches. Try another word, or clear the filters.
    </p>
  );
}

function NothingYet({ canChange }: { canChange: boolean }) {
  return (
    <div className="grid max-w-prose justify-items-start gap-4 border-t border-border pt-7">
      <h2 className="text-lg">Your shelves are empty</h2>
      <p className="text-muted-foreground">
        {canChange
          ? "Add what's in the fridge first. Things with a date on them are the most useful to have here."
          : "When someone in your household adds groceries, you'll see them here."}
      </p>
    </div>
  );
}
