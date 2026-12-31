"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import { finishShoppingAction } from "@/app/(dashboard)/shopping/actions";
import { useInventory } from "@/components/inventory/inventory-context";
import { Shelf } from "@/components/layout/page";
import { DayField, DiscountAndTaxFields, StoreField, TotalFields } from "@/components/purchases/paid-fields";
import { ReviewLines, toLineInputs } from "@/components/purchases/review-lines";
import { SavePurchase } from "@/components/purchases/save-purchase";
import { Button } from "@/components/ui/button";
import { usePurchaseForm } from "@/hooks/use-purchase-form";
import { useRequestId } from "@/hooks/use-request-id";
import type { AddedAlready, SuggestedLine } from "@/lib/utilities/purchase-review";
import { type PutAwayDetails, putAwaySchema } from "@/lib/validation/purchases";
import type { ListEntry } from "@/services/inventory/grocery-settings-service";
import type { KnownProduct } from "@/services/inventory/inventory-service";

interface PutAwayFormProps {
  list: { id: string; name: string };
  lines: SuggestedLine[];
  products: KnownProduct[];
  categories: ListEntry[];
  stores: string[];
  addedAlready: AddedAlready[];
  today: string;
}

export function PutAwayForm({
  list,
  lines,
  products,
  categories,
  stores,
  addedAlready,
  today,
}: PutAwayFormProps) {
  const { canSeeMoney } = useInventory();
  const router = useRouter();
  const request = useRequestId();
  const { form, register, fieldError, onSubmit, ...saving } = usePurchaseForm({
    schema: putAwaySchema,
    defaultValues: {
      storeName: "",
      purchasedOn: today,
      taxes: [],
      discountTotal: "",
      total: "",
      paymentMethod: "",
      lines: toLineInputs(lines),
    },
    action: (values: PutAwayDetails, { allowDuplicate }) =>
      finishShoppingAction({ listId: list.id, requestId: request.idFor(values) }, values, allowDuplicate),
    onSuccess: (_, values) => {
      request.finish();
      toast.success(describe(countActions(values.lines), list.name));
      router.push(`/shopping/${list.id}`);
    },
  });
  const parts = { form, register, fieldError };
  const current = useWatch({ control: form.control, name: "lines" });
  const counts = countActions(current);

  return (
    <form onSubmit={onSubmit} noValidate>
      <Shelf
        title="In the basket"
        count={current.length}
        description="Say where each thing goes, and copy the date from the package if it has one."
      >
        <ReviewLines
          kind="shopping_list"
          parts={parts}
          suggested={lines}
          products={products}
          categories={categories}
          addedAlready={addedAlready}
        />
      </Shelf>
      {canSeeMoney ? (
        <>
          <Shelf
            title="What you paid"
            description="Optional. It only counts as spending when there is a total."
          >
            <div className="grid max-w-md gap-5">
              <DayField {...parts} label="Bought on" />
              <StoreField {...parts} stores={stores} />
              <TotalFields {...parts} />
            </div>
          </Shelf>
          <Shelf title="Discounts and tax">
            <DiscountAndTaxFields {...parts} />
          </Shelf>
        </>
      ) : (
        <Shelf title="Day">
          <div className="max-w-52">
            <DayField {...parts} label="Bought on" />
          </div>
        </Shelf>
      )}
      <SavePurchase form={form} label={labelFor(counts)} {...saving}>
        <Button asChild variant="ghost">
          <Link href={`/shopping/${list.id}`}>Back to the list</Link>
        </Button>
      </SavePurchase>
    </form>
  );
}

const items = (count: number) => (count === 1 ? "1 item" : `${count} items`);

function countActions(lines: { action: string }[]) {
  const count = (wanted: string) => lines.filter(({ action }) => action === wanted).length;
  return { added: count("add"), kept: count("keep") };
}

type Counts = ReturnType<typeof countActions>;

function labelFor({ added, kept }: Counts): string {
  if (added > 0) return `Put away ${items(added)}`;
  return kept > 0 ? `Take ${items(kept)} off the list` : "Save";
}

function describe({ added, kept }: Counts, listName: string): string {
  if (added > 0) return `${items(added)} put away`;
  return kept > 0 ? `${items(kept)} taken off ${listName}` : `Everything is back on ${listName}`;
}
