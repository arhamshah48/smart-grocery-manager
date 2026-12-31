"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useInventory } from "@/components/inventory/inventory-context";
import { Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { formatQuantity } from "@/constants/units";
import { useAddToList } from "@/hooks/use-add-to-list";
import type { ShoppingSuggestions, Suggestion } from "@/services/shopping/shopping-service";

interface SuggestionsProps {
  list: { id: string; name: string };
  suggestions: ShoppingSuggestions;
}

/** Things to put on the list in one tap, each with the reason it is here. */
export function Suggestions({ list, suggestions }: SuggestionsProps) {
  const { add, isPending, error } = useAddToList();
  const [pending, setPending] = useState<string>();
  const { runningLow, ranOut, boughtBefore, lastShop } = suggestions;
  const groups = [
    { title: "Running low", items: runningLow },
    { title: "Ran out", items: ranOut },
    { title: "Bought before", items: boughtBefore },
  ].filter(({ items }) => items.length > 0);
  if (groups.length === 0) return null;

  const put = (key: string, items: Suggestion[]) => {
    setPending(key);
    add(list, items);
  };

  return (
    <Shelf title="Suggestions" description="Not on any of your lists yet.">
      <div className="grid gap-6">
        <FormError>{error}</FormError>
        {groups.map(({ title, items }) => (
          <div key={title} className="grid gap-2.5">
            <div className="flex flex-wrap items-center gap-x-4">
              <h3 className="text-sm">{title}</h3>
              {items.length > 1 && title === "Running low" && (
                <AddAll
                  label={`Add all ${items.length}`}
                  isPending={isPending && pending === title}
                  onClick={() => put(title, items)}
                />
              )}
              {lastShop.length > 1 && title === "Bought before" && (
                <AddAll
                  label={`Add all ${lastShop.length} from last time`}
                  isPending={isPending && pending === title}
                  onClick={() => put(title, lastShop)}
                />
              )}
            </div>
            <ul className="flex min-w-0 flex-wrap gap-2">
              {items.map((item) => (
                <SuggestionChip
                  key={item.name}
                  item={item}
                  isPending={isPending && pending === item.name}
                  onAdd={() => put(item.name, [item])}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Shelf>
  );
}

function AddAll({ label, ...props }: { label: string; isPending: boolean; onClick: () => void }) {
  return (
    <Button variant="link" size="inline" className="min-h-6" {...props}>
      {label}
    </Button>
  );
}

function SuggestionChip({
  item: { name, quantity, unit },
  isPending,
  onAdd,
}: {
  item: Suggestion;
  isPending: boolean;
  onAdd: () => void;
}) {
  const { locale } = useInventory();
  return (
    <li className="max-w-full">
      <Button
        variant="secondary"
        className="max-w-full"
        aria-label={`Add ${name}`}
        isPending={isPending}
        onClick={onAdd}
      >
        {!isPending && <Plus aria-hidden />}
        <span className="truncate">
          {name}
          {quantity !== null && unit && (
            <span className="ml-1.5 font-normal text-muted-foreground figures">
              {formatQuantity(quantity, unit, locale)}
            </span>
          )}
        </span>
      </Button>
    </li>
  );
}
