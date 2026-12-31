"use client";

import { Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { addGroceriesAction } from "@/app/(dashboard)/inventory/actions";
import { Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { formatQuantity } from "@/constants/units";
import { useRequestId } from "@/hooks/use-request-id";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import { useInventory } from "./inventory-context";
import { toastWithUndo } from "./undo-toast";

/** What this household buys again and again, added the same way as last time in one tap. */
export function UsualGroceries({
  householdId,
  products,
  today,
}: {
  householdId: string;
  products: KnownProduct[];
  today: string;
}) {
  const { places, locale } = useInventory();
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const request = useRequestId();

  const add = ({ id, name, categoryId, locationId, lastAmount }: KnownProduct) => {
    if (isPending || !lastAmount) return;
    const values = {
      productName: name,
      categoryId,
      locationId,
      ...lastAmount,
      dateType: "best_before",
      purchasedOn: today,
    };
    setPendingId(id);
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await addGroceriesAction(
          { id: householdId, requestId: request.idFor(values) },
          values,
        );
        if (!result.ok) return setError(result.message);
        request.finish();
        const amount = formatQuantity(lastAmount.quantity, lastAmount.unit, locale);
        const place = places.find((candidate) => candidate.id === locationId)?.name;
        toastWithUndo(`Added ${amount} of ${name} to ${place}, without a date`, result.data.movementId);
      } catch {
        setError("We can't reach the server. Check your connection and try again.");
      }
    });
  };

  return (
    <Shelf title="Usual" description="One tap adds the same amount to the same place, without a date.">
      <div className="grid gap-3">
        <ul className="flex min-w-0 flex-wrap gap-2">
          {products.map((product) => (
            <li key={product.id} className="max-w-full">
              <Button
                variant="secondary"
                className="max-w-full"
                isPending={isPending && pendingId === product.id}
                onClick={() => add(product)}
              >
                {!(isPending && pendingId === product.id) && <Plus aria-hidden />}
                <span className="truncate">
                  {product.name}{" "}
                  <span className="font-normal text-muted-foreground figures">
                    {formatQuantity(product.lastAmount!.quantity, product.lastAmount!.unit, locale)}
                  </span>
                </span>
              </Button>
            </li>
          ))}
        </ul>
        <FormError>{error}</FormError>
      </div>
    </Shelf>
  );
}
