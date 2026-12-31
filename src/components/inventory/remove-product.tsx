"use client";

import { removeProductAction } from "@/app/(dashboard)/inventory/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function RemoveProduct({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Remove from the list</Button>}
      title={`Remove ${name}?`}
      description="It stops showing here. Its history is kept, and adding it again brings it back."
      confirmLabel="Remove"
      onConfirm={() => removeProductAction(id)}
    />
  );
}
