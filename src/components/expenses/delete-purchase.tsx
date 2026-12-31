"use client";

import { deletePurchaseAction } from "@/app/(dashboard)/expenses/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeletePurchase({ purchaseId, hasReceipt }: { purchaseId: string; hasReceipt: boolean }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Delete purchase</Button>}
      title="Delete this purchase?"
      description={
        hasReceipt
          ? "It no longer counts as spending, and its receipt is deleted too. The groceries stay in your inventory."
          : "It no longer counts as spending. The groceries stay in your inventory."
      }
      confirmLabel="Delete"
      onConfirm={() => deletePurchaseAction(purchaseId)}
    />
  );
}
