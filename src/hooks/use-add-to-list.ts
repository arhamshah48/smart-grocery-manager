"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { addShoppingItemsAction } from "@/app/(dashboard)/shopping/actions";
import type { MeasurementUnit } from "@/constants/units";

export interface ItemToAdd {
  name: string;
  quantity?: number | null;
  unit?: MeasurementUnit | null;
  note?: string | null;
  categoryId?: string;
}

/** Puts things on a shopping list, from wherever that is offered. */
export function useAddToList() {
  const attempt = useRef<{ key: string; ids: string[] }>(undefined);
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  const add = (list: { id: string; name: string }, items: ItemToAdd[], onAdded?: () => void) => {
    if (isPending || items.length === 0) return;
    // The same IDs when it is tried again, so an answer that got lost doesn't add things twice.
    const key = JSON.stringify([list.id, items]);
    if (attempt.current?.key !== key) attempt.current = { key, ids: items.map(() => crypto.randomUUID()) };
    const { ids } = attempt.current;
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await addShoppingItemsAction(
          list.id,
          items.map(({ name, quantity, unit, note, categoryId }, index) => ({
            id: ids[index],
            name,
            quantity: quantity ?? "",
            unit: unit ?? undefined,
            note: note ?? "",
            categoryId,
          })),
        );
        if (!result.ok) return setError(Object.values(result.fieldErrors ?? {})[0] ?? result.message);
        attempt.current = undefined;
        toast.success(describe(items, result.data.added, list.name));
        onAdded?.();
      } catch {
        setError("We can't reach the server. Check your connection and try again.");
      }
    });
  };
  return { add, isPending, error, clearError: () => setError(undefined) };
}

function describe(items: ItemToAdd[], added: number, listName: string): string {
  if (items.length === 1) {
    return added === 0
      ? `${items[0]!.name} is on ${listName} already`
      : `${items[0]!.name} is on ${listName}`;
  }
  if (added === 0) return `Those are all on ${listName} already`;
  const rest = items.length - added;
  const count = `Added ${added === 1 ? "1 thing" : `${added} things`} to ${listName}`;
  return rest === 0 ? count : `${count}. ${rest === 1 ? "One was" : `${rest} were`} there already.`;
}
