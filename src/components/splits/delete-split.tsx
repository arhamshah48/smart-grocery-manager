"use client";

import { deleteSplitAction } from "@/app/(dashboard)/expenses/splits/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteSplit({ splitId }: { splitId: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Delete split</Button>}
      title="Delete this split?"
      description="Everyone who shares it stops seeing it. Your expenses stay as they are."
      confirmLabel="Delete"
      onConfirm={() => deleteSplitAction(splitId)}
    />
  );
}
