"use client";

import type { ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import { confirmReceiptAction } from "@/app/(dashboard)/inventory/receipts/actions";
import { Shelf } from "@/components/layout/page";
import { DayField, DiscountAndTaxFields, StoreField, TotalFields } from "@/components/purchases/paid-fields";
import { ReviewLines, toLineInputs } from "@/components/purchases/review-lines";
import { SavePurchase } from "@/components/purchases/save-purchase";
import { usePurchaseForm } from "@/hooks/use-purchase-form";
import type { AddedAlready, SuggestedLine, WantedAlready } from "@/lib/utilities/purchase-review";
import { type PurchaseDetails, receiptReviewSchema } from "@/lib/validation/purchases";
import type { ListEntry } from "@/services/inventory/grocery-settings-service";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import type { Receipt } from "@/services/receipts/receipt-service";

interface ReviewReceiptProps {
  receipt: Pick<Receipt, "id" | "storeName" | "purchasedOn" | "taxes" | "discountTotal" | "total">;
  lines: SuggestedLine[];
  picture: ReactNode;
  products: KnownProduct[];
  categories: ListEntry[];
  stores: string[];
  addedAlready: AddedAlready[];
  wanted: WantedAlready[];
}

export function ReviewReceipt({
  receipt,
  lines,
  picture,
  products,
  categories,
  stores,
  addedAlready,
  wanted,
}: ReviewReceiptProps) {
  const { form, register, fieldError, onSubmit, ...saving } = usePurchaseForm({
    schema: receiptReviewSchema,
    defaultValues: {
      storeName: receipt.storeName ?? "",
      purchasedOn: receipt.purchasedOn ?? "",
      taxes: receipt.taxes,
      discountTotal: receipt.discountTotal || "",
      total: receipt.total ?? "",
      paymentMethod: "",
      lines: toLineInputs(lines),
    },
    action: (values: PurchaseDetails, { allowDuplicate }) =>
      confirmReceiptAction(receipt.id, values, allowDuplicate),
    onSuccess: (_, values) => {
      const added = values.lines.filter(({ action }) => action === "add").length;
      toast.success(
        added === 0 ? "Purchase saved" : `Saved, and added ${added === 1 ? "1 item" : `${added} items`}`,
      );
      // The same address now shows what was saved, which starts at the top.
      document.getElementById("content")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    },
  });
  const parts = { form, register, fieldError };
  const current = useWatch({ control: form.control, name: "lines" });
  const count = current.filter(({ action }) => action === "add").length;

  return (
    <form onSubmit={onSubmit} noValidate>
      <Shelf title="Receipt">
        <div className="grid items-start gap-6 sm:grid-cols-2">
          {picture}
          <div className="grid gap-5">
            <StoreField {...parts} stores={stores} />
            <DayField {...parts} label="Date on the receipt" />
            <TotalFields {...parts} />
          </div>
        </div>
      </Shelf>
      <Shelf
        title="Lines"
        count={current.length}
        description="Receipts don't say when food goes off or where it's kept, so add that here."
      >
        <ReviewLines
          kind="receipt"
          parts={parts}
          suggested={lines}
          products={products}
          categories={categories}
          addedAlready={addedAlready}
          wanted={wanted}
          emptyText="No lines could be read. Add them yourself, or save a clearer photo as a new receipt."
        />
      </Shelf>
      <Shelf title="Discounts and tax">
        <DiscountAndTaxFields {...parts} />
      </Shelf>
      <SavePurchase
        form={form}
        label={count === 0 ? "Save purchase" : `Save and add ${count === 1 ? "1 item" : `${count} items`}`}
        {...saving}
      />
    </form>
  );
}
