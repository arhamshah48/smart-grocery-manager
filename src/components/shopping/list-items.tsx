"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { removeShoppingItemAction, setShoppingItemBoughtAction } from "@/app/(dashboard)/shopping/actions";
import { useInventory } from "@/components/inventory/inventory-context";
import { RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { formatQuantity } from "@/constants/units";
import { useAddToList } from "@/hooks/use-add-to-list";
import { groupByCategory } from "@/lib/utilities/shopping-groups";
import type { ShoppingItem } from "@/services/shopping/shopping-service";
import { EditItem } from "./edit-item";
import { WatchPrice } from "./watch-price";
import { ItemPrice, StorePrices, useStorePrices } from "./store-prices";

interface ListItemsProps {
  list: { id: string; name: string };
  items: ShoppingItem[];
  categories: { id: string; name: string }[];
  /** Who is looking, so things only say who ticked them off when it was someone else. */
  myName: string;
  /** Where to look up store prices. Nothing when they are off. */
  priceCity?: string;
  householdId: string;
  /** What someone wants to hear about when it gets cheaper. */
  alerts: { id: string; name: string }[];
}

type Change = { type: "tick"; id: string; isBought: boolean } | { type: "remove"; id: string };

function applyChange(items: ShoppingItem[], change: Change): ShoppingItem[] {
  if (change.type === "remove") return items.filter(({ id }) => id !== change.id);
  return items.map((item) =>
    item.id === change.id
      ? { ...item, boughtAt: change.isBought ? new Date().toISOString() : null, boughtBy: null }
      : item,
  );
}

/** The list itself. Ticking something off shows at once, because stores have bad reception. */
export function ListItems({
  list,
  items: savedItems,
  categories,
  myName,
  priceCity,
  householdId,
  alerts,
}: ListItemsProps) {
  const { canChange } = useInventory();
  const [items, change] = useOptimistic(savedItems, applyChange);
  const [, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  const { add } = useAddToList();
  const focusNext = useRef<string>(undefined);
  useRefreshOnReturn();
  const lookup = useStorePrices(list.id, savedItems, priceCity);

  const toBuy = items.filter(({ boughtAt }) => !boughtAt);
  const basket = items
    .filter(({ boughtAt }) => boughtAt)
    .sort((a, b) => Date.parse(b.boughtAt!) - Date.parse(a.boughtAt!));

  // Something that is ticked moves to the other shelf, and would take the keyboard's place on the
  // page with it. The next thing to tick gets it instead.
  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus({ preventScroll: true });
    focusNext.current = undefined;
  });

  const run = (
    next: Change,
    action: () => ReturnType<typeof removeShoppingItemAction>,
    onDone?: () => void,
  ) =>
    startTransition(async () => {
      change(next);
      try {
        const result = await action();
        if (!result.ok) toast.error(result.message);
        else onDone?.();
      } catch {
        toast.error("We can't reach the server, so that wasn't saved. Try again.");
      }
    });

  const tick = (item: ShoppingItem, isBought: boolean) => {
    const shelf = item.boughtAt ? basket : toBuy;
    const index = shelf.findIndex(({ id }) => id === item.id);
    const next = shelf[index + 1] ?? shelf[index - 1];
    focusNext.current = tickId(next?.id ?? item.id);
    setAnnouncement(isBought ? `${item.name} is in the basket` : `${item.name} is back on the list`);
    run({ type: "tick", id: item.id, isBought }, () => setShoppingItemBoughtAction(item.id, isBought));
  };

  const remove = (item: ShoppingItem) =>
    run(
      { type: "remove", id: item.id },
      () => removeShoppingItemAction(item.id),
      () =>
        toast.success(`${item.name} is off the list`, {
          duration: 8000,
          action: { label: "Undo", onClick: () => add(list, [item]) },
        }),
    );

  const row = (item: ShoppingItem) => (
    <ItemRow
      key={item.id}
      item={item}
      myName={myName}
      price={
        priceCity &&
        !item.boughtAt && (
          <ItemPrice item={item} city={priceCity} found={lookup.found}>
            {canChange && (
              <WatchPrice
                householdId={householdId}
                name={item.name}
                alertId={alerts.find(({ name }) => name.toLowerCase() === item.name.toLowerCase())?.id}
              />
            )}
          </ItemPrice>
        )
      }
      onTick={(isBought) => tick(item, isBought)}
      edit={canChange && <EditItem item={item} categories={categories} onRemove={() => remove(item)} />}
    />
  );

  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {toBuy.length > 0 && (
        <Shelf title="To buy" count={toBuy.length}>
          <div className="grid grid-cols-1 gap-5">
            {groupByCategory(toBuy).map(({ id, name, items: group }) => (
              <section key={id} aria-labelledby={`group-${id}`} className="grid grid-cols-1 gap-2">
                <h3 id={`group-${id}`} className="text-sm font-medium text-muted-foreground">
                  {name}
                </h3>
                <RowList>{group.map(row)}</RowList>
              </section>
            ))}
          </div>
        </Shelf>
      )}
      {basket.length > 0 && (
        <Shelf
          title="In the basket"
          count={basket.length}
          action={
            canChange && (
              <Button asChild>
                <Link href={`/shopping/${list.id}/put-away`}>Put away</Link>
              </Button>
            )
          }
        >
          <RowList>{basket.map(row)}</RowList>
        </Shelf>
      )}
      {priceCity && toBuy.length > 0 && <StorePrices items={toBuy} city={priceCity} lookup={lookup} />}
    </>
  );
}

const tickId = (itemId: string) => `tick-${itemId}`;

function ItemRow({
  item: { id, name, quantity, unit, note, boughtAt, boughtBy },
  myName,
  price,
  onTick,
  edit,
}: {
  item: ShoppingItem;
  myName: string;
  price: React.ReactNode;
  onTick: (isBought: boolean) => void;
  edit: React.ReactNode;
}) {
  const { canChange, locale } = useInventory();
  const amount = quantity !== null && unit && formatQuantity(quantity, unit, locale);
  const details = [note, boughtBy && boughtBy !== myName && `Ticked off by ${boughtBy}`]
    .filter(Boolean)
    .join(". ");
  const text = (
    <span className="grid min-w-0 py-1">
      <span className="break-words">
        <span className={boughtAt ? "text-muted-foreground line-through" : "font-medium"}>{name}</span>
        {amount && <span className="ml-2 text-muted-foreground figures">{amount}</span>}
      </span>
      {details && <span className="text-sm break-words text-muted-foreground">{details}</span>}
    </span>
  );

  if (!canChange) {
    return (
      <li className="px-4 py-2">
        {text}
        {price}
      </li>
    );
  }
  return (
    <li className="animate-settle">
      <div className="flex items-center gap-1 pr-1.5">
        <label className="flex min-h-13 min-w-0 flex-1 cursor-pointer items-center gap-3.5 py-1 pl-4">
          <input
            id={tickId(id)}
            type="checkbox"
            checked={Boolean(boughtAt)}
            onChange={(event) => onTick(event.target.checked)}
            className="tick size-6 shrink-0 cursor-pointer lg:size-5.5"
          />
          {text}
        </label>
        {edit}
      </div>
      {price && <div className="-mt-1.5 pr-4 pb-2 pl-13.5 lg:pl-13">{price}</div>}
    </li>
  );
}

/** Someone else may have changed the list while the phone was in a pocket. */
function useRefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [router]);
}
