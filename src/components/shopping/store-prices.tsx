"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useInventory } from "@/components/inventory/inventory-context";
import { RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatQuantity } from "@/constants/units";
import { type RankedOffer, summariseStores } from "@/lib/prices/compare";
import { formatMoney } from "@/lib/utilities/money";
import type { ListPrices } from "@/services/prices/price-service";
import type { ShoppingItem } from "@/services/shopping/shopping-service";

interface Lookup {
  found?: ListPrices;
  hasFailed: boolean;
  retry: () => void;
}

/** Asked for after the list is there, so a slow or broken price service never holds it up. */
export function useStorePrices(listId: string, items: ShoppingItem[], city?: string): Lookup {
  const [answer, setAnswer] = useState<{ found?: ListPrices; hasFailed: boolean }>({ hasFailed: false });
  const [attempts, setAttempts] = useState(0);
  // Ticking something off or changing an amount doesn't change any price.
  const wanted = items
    .map(({ id, name }) => `${id} ${name}`)
    .sort()
    .join("\n");

  useEffect(() => {
    if (!city || !wanted) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/shopping/${listId}/prices`, { signal: controller.signal });
        if (!response.ok) throw new Error("No prices");
        const found = (await response.json()) as ListPrices;
        setAnswer({ found, hasFailed: false });
      } catch {
        if (!controller.signal.aborted) setAnswer(({ found }) => ({ found, hasFailed: true }));
      }
    };
    // Several things are often written down in a row.
    const timer = setTimeout(load, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [listId, city, wanted, attempts]);

  const retry = () => {
    setAnswer(({ found }) => ({ found, hasFailed: false }));
    setAttempts((count) => count + 1);
  };
  return { ...answer, retry };
}

/** "$1.04 at Walmart" under something on the list. Opens what every store asks. */
export function ItemPrice({ item, city, found }: { item: ShoppingItem; city: string; found?: ListPrices }) {
  const { locale } = useInventory();
  const offers = found?.prices[item.id];
  const best = offers?.[0];
  if (!found || !best) return null;
  return (
    <Dialog>
      <DialogTrigger className="group flex min-h-6 max-w-full items-center gap-1 rounded-control text-left text-sm">
        <span className="min-w-0 truncate">
          <span className="font-medium text-primary figures underline-offset-4 group-hover:underline">
            {priceFor(best, found.currencyCode, locale)} at {best.store}
          </span>
          <span className="ml-2 text-muted-foreground">{best.product}</span>
        </span>
        <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      </DialogTrigger>
      <DialogContent
        title={`${item.name} in ${city}`}
        description={
          best.per100
            ? "The best price for its size comes first."
            : "Lowest price first. The stores don't say how much is in each."
        }
      >
        <ol className="grid gap-4">
          {offers.map((offer) => (
            <Offer key={`${offer.store} ${offer.product}`} offer={offer} currencyCode={found.currencyCode} />
          ))}
        </ol>
        <p className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
          <Source updatedOn={found.updatedOn} />
        </p>
      </DialogContent>
    </Dialog>
  );
}

/** "$9.64 for 4.54 kg". A price says little without how much it buys. */
function priceFor({ price, pack }: RankedOffer, currencyCode: string, locale: string): string {
  const money = formatMoney(price, currencyCode, locale);
  if (!pack) return money;
  return `${money} for ${pack.isEstimate ? "about " : ""}${formatQuantity(pack.quantity, pack.unit, locale)}`;
}

function Offer({ offer, currencyCode }: { offer: RankedOffer; currencyCode: string }) {
  const { locale } = useInventory();
  const { store, product, per100 } = offer;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
      <span className="font-medium">{store}</span>
      <span className="text-right font-medium figures">{priceFor(offer, currencyCode, locale)}</span>
      <span className="text-sm break-words text-muted-foreground">{product}</span>
      <span className="text-right text-sm text-muted-foreground figures">
        {per100 &&
          `${formatMoney(per100.price, currencyCode, locale)} for ${formatQuantity(100, per100.unit, locale)}`}
      </span>
    </li>
  );
}

const MOST_STORES = 5;

/** Which store to go to for the whole list, and what nobody has a price for. */
export function StorePrices({
  items,
  city,
  lookup: { found, hasFailed, retry },
}: {
  items: ShoppingItem[];
  city: string;
  lookup: Lookup;
}) {
  if (!found) {
    return (
      <Shelf title="Store prices" description={city}>
        {hasFailed ? (
          <div className="grid justify-items-start gap-3">
            <p role="alert" className="text-muted-foreground">
              We can&apos;t get prices right now. Your list works as usual.
            </p>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="grid gap-2">
            <span className="sr-only">Looking up prices</span>
            <Skeleton className="h-13" />
            <Skeleton className="h-13" />
          </div>
        )}
      </Shelf>
    );
  }

  const priced = items.filter(({ id }) => found.prices[id]?.length);
  const withoutPrice = items.filter(({ id }) => !found.prices[id]?.length);
  const stores = summariseStores(priced.map(({ id }) => found.prices[id]!));
  return (
    <Shelf title="Store prices" description={city}>
      <div className="grid gap-4">
        {stores.length > 0 && (
          <RowList>
            {stores.slice(0, MOST_STORES).map(({ store, has, cheapest }) => (
              <li key={store} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3">
                <span className="font-medium">{store}</span>
                <span className="text-sm text-muted-foreground figures">
                  {cheapest > 0 ? `Cheapest for ${cheapest}, has ${has}` : `Has ${has}`} of {items.length}
                </span>
              </li>
            ))}
          </RowList>
        )}
        {withoutPrice.length > 0 && (
          <p className="text-sm break-words text-muted-foreground">
            No price found for {withoutPrice.map(({ name }) => name).join(", ")}.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          <Source updatedOn={found.updatedOn} />
        </p>
      </div>
    </Shelf>
  );
}

function Source({ updatedOn }: { updatedOn?: string }) {
  const { locale } = useInventory();
  const day =
    updatedOn &&
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(updatedOn));
  return (
    <>
      Estimates from{" "}
      <a href="https://huntprice.ca" target="_blank" rel="noreferrer" className="text-primary underline">
        HuntPrice
      </a>
      {day && `, updated ${day}`}. Prices can differ in the store.
    </>
  );
}
