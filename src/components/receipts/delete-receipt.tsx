"use client";

import { deleteReceiptAction } from "@/app/(dashboard)/inventory/receipts/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteReceipt({ receiptId, isSaved }: { receiptId: string; isSaved: boolean }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Delete receipt</Button>}
      title="Delete this receipt?"
      description={
        isSaved
          ? "The picture and what was read from it are deleted for good. The purchase and the groceries stay."
          : "The picture and what was read from it are deleted for good. Nothing from it is in your inventory."
      }
      confirmLabel="Delete receipt"
      onConfirm={() => deleteReceiptAction(receiptId)}
    />
  );
}
