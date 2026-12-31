"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { recordPurchaseAction, updatePurchaseAction } from "@/app/(dashboard)/expenses/actions";
import { Shelf } from "@/components/layout/page";
import { DayField, DiscountAndTaxFields, StoreField, TotalFields } from "@/components/purchases/paid-fields";
import { PurchaseLines } from "@/components/purchases/purchase-lines";
import { SavePurchase } from "@/components/purchases/save-purchase";
import { Button } from "@/components/ui/button";
import { usePurchaseForm } from "@/hooks/use-purchase-form";
import { useRequestId } from "@/hooks/use-request-id";
import { type PurchaseDetails, purchaseSchema } from "@/lib/validation/purchases";
import type { Purchase } from "@/services/purchases/purchase-service";

interface PurchaseFormProps {
  householdId: string;
  /** The one to change. Without it, a new one is recorded. */
  purchase?: Purchase;
  products: { id: string; name: string; categoryId: string }[];
  categories: { id: string; name: string }[];
  stores: string[];
  today: string;
}

export function PurchaseForm({
  householdId,
  purchase,
  products,
  categories,
  stores,
  today,
}: PurchaseFormProps) {
  const router = useRouter();
  const request = useRequestId();
  const { form, register, fieldError, onSubmit, ...saving } = usePurchaseForm({
    schema: purchaseSchema,
    defaultValues: {
      storeName: purchase?.storeName ?? "",
      purchasedOn: purchase?.purchasedOn ?? today,
      taxes: purchase?.taxes ?? [],
      discountTotal: purchase?.discountTotal || "",
      total: purchase?.total.toFixed(2) ?? "",
      paymentMethod: purchase?.paymentMethod ?? "",
      lines: (purchase?.items ?? []).map(({ id, description, lineTotal, categoryId }) => ({
        itemId: id,
        action: "keep",
        name: description,
        lineTotal: lineTotal?.toFixed(2) ?? "",
        categoryId: categoryId ?? "",
      })),
    },
    action: async (values: PurchaseDetails, { allowDuplicate }) => {
      if (purchase) return updatePurchaseAction(purchase.id, values);
      const target = { id: householdId, requestId: request.idFor(values) };
      const result = await recordPurchaseAction(target, values, allowDuplicate);
      return result.ok ? { ok: true as const, data: undefined } : result;
    },
    onSuccess: (_, { purchasedOn }) => {
      request.finish();
      toast.success(purchase ? "Purchase saved" : "Purchase recorded");
      router.push(purchase ? `/expenses/${purchase.id}` : `/expenses?month=${purchasedOn.slice(0, 7)}`);
    },
  });
  const parts = { form, register, fieldError };

  return (
    <form onSubmit={onSubmit} noValidate>
      <Shelf title="Purchase">
        <div className="grid max-w-md gap-5">
          <DayField {...parts} label="Bought on" />
          <StoreField {...parts} stores={stores} />
          <TotalFields {...parts} />
        </div>
      </Shelf>
      <Shelf
        title="What you bought"
        description="Optional. With prices and categories, you can see where the money goes."
      >
        <PurchaseLines parts={parts} products={products} categories={categories} />
      </Shelf>
      <Shelf title="Discounts and tax">
        <DiscountAndTaxFields {...parts} />
      </Shelf>
      <SavePurchase form={form} label={purchase ? "Save changes" : "Record purchase"} {...saving}>
        <Button asChild variant="ghost">
          <Link href={purchase ? `/expenses/${purchase.id}` : "/expenses"}>
            {purchase ? "Back to the purchase" : "Back to expenses"}
          </Link>
        </Button>
      </SavePurchase>
    </form>
  );
}
