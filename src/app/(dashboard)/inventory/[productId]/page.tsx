import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { ItemRow } from "@/components/inventory/item-row";
import { ProductForm } from "@/components/inventory/product-form";
import { RemoveProduct } from "@/components/inventory/remove-product";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { formatQuantity } from "@/constants/units";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { formatDateTime, formatRelative } from "@/lib/utilities/dates";
import { idSchema } from "@/lib/validation/households";
import { requireHousehold } from "@/services/households/household-service";
import { describeMovement } from "@/services/inventory/describe-movement";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { findProduct, listMovements, listProductItems } from "@/services/inventory/inventory-service";

export const metadata: Metadata = { title: "Product" };

const HISTORY_PAGE_SIZE = 20;

export default async function ProductPage({ params, searchParams }: PageProps<"/inventory/[productId]">) {
  const productId = idSchema.safeParse((await params).productId);
  if (!productId.success) notFound();
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 1000 ? requested : 1;

  const household = await requireHousehold();
  const [product, items, history, categories, places] = await Promise.all([
    findProduct(household.id, productId.data),
    listProductItems(household.id, productId.data),
    listMovements(household.id, productId.data, { limit: HISTORY_PAGE_SIZE, page }),
    listCategories(household.id),
    listPlaces(household.id),
  ]);
  if (!product) notFound();

  const { locale, timezone } = household;
  const canChange = canChangeGroceries(household.role);
  const now = new Date();
  const low =
    product.lowStockQuantity !== null &&
    `${product.isLow ? "Running low: under" : "Low below"} ${formatQuantity(product.lowStockQuantity, product.defaultUnit, locale)}`;

  return (
    <InventoryProvider
      places={places.map(({ id, name }) => ({ id, name }))}
      locale={locale}
      measurementSystem={household.measurementSystem}
      currencyCode={household.currencyCode}
      canChange={canChange}
    >
      <PageHeader
        title={product.name}
        description={[
          product.batchCount === 0
            ? "None left"
            : `${formatQuantity(product.quantity, product.defaultUnit, locale)} in stock`,
          product.categoryName,
          low,
        ]
          .filter(Boolean)
          .join(". ")}
        action={
          canChange && (
            <Button asChild>
              <Link href={`/inventory/new?product=${product.id}`}>Add more</Link>
            </Button>
          )
        }
      />
      {items.length > 0 && (
        <Shelf title="In stock" description={items.length > 1 ? "Use the top one first." : undefined}>
          <RowList>
            {items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                title="place"
                locale={locale}
                today={todayIn(timezone, now)}
              />
            ))}
          </RowList>
        </Shelf>
      )}
      <Shelf title="History">
        {history.movements.length > 0 ? (
          <RowList>
            {history.movements.map((movement) => {
              const date = new Date(movement.createdAt);
              return (
                <li
                  key={movement.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-4 py-3"
                >
                  <p className="min-w-0 break-words">
                    <span className="font-medium">{movement.actorName}</span>{" "}
                    {describeMovement(movement, locale)}
                  </p>
                  <time
                    dateTime={movement.createdAt}
                    title={formatDateTime(date, { locale, timezone })}
                    className="shrink-0 text-sm text-muted-foreground figures"
                  >
                    {formatRelative(date, now, { locale, timezone })}
                  </time>
                </li>
              );
            })}
          </RowList>
        ) : (
          <p className="text-muted-foreground">There is nothing this far back.</p>
        )}
        {(page > 1 || history.hasMore) && (
          <nav aria-label="History pages" className="mt-4 flex gap-2">
            {page > 1 && (
              <Button asChild variant="secondary">
                <Link href={`/inventory/${product.id}?page=${page - 1}`}>Newer</Link>
              </Button>
            )}
            {history.hasMore && (
              <Button asChild variant="secondary">
                <Link href={`/inventory/${product.id}?page=${page + 1}`}>Older</Link>
              </Button>
            )}
          </nav>
        )}
      </Shelf>
      {canChange && (
        <Shelf title="Product" description="Applies to every purchase of it.">
          <ProductForm
            // Starts again from what was saved, including changes someone else made.
            key={JSON.stringify([
              product.name,
              product.categoryId,
              product.defaultUnit,
              product.lowStockQuantity,
            ])}
            product={product}
            categories={categories.map(({ id, name }) => ({ id, name }))}
          />
        </Shelf>
      )}
      {canChange && product.batchCount === 0 && (
        <Shelf title="Remove" description="If you won't buy it again.">
          <RemoveProduct id={product.id} name={product.name} />
        </Shelf>
      )}
    </InventoryProvider>
  );
}
