"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addReceiptAction } from "@/app/(dashboard)/inventory/receipts/actions";
import { FormError } from "@/components/ui/field";
import { PhotoPicker } from "./photo-picker";
import { shrinkPhoto } from "@/lib/utilities/shrink-photo";
import { MAX_RECEIPT_BYTES } from "@/lib/validation/purchases";

export function UploadReceipt() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  const send = (file: File) => {
    setError(undefined);
    startTransition(async () => {
      const upload = await shrinkPhoto(file);
      // Checked here too, because the server drops a request this big without an explanation.
      if (upload.size > MAX_RECEIPT_BYTES) {
        setError("That file is over 4 MB. Take a photo of the receipt instead.");
        return;
      }
      const form = new FormData();
      form.set("file", upload, "receipt");
      try {
        const result = await addReceiptAction(form);
        if (!result.ok) return setError(result.message);
        if (!result.data.isNew) toast("You've added this receipt before. Here it is.");
        router.push(`/inventory/receipts/${result.data.receiptId}`);
      } catch {
        setError("We can't reach the server. Check your connection and try again.");
      }
    });
  };

  return (
    <div className="grid max-w-md gap-4">
      <PhotoPicker fileLabel="Receipt file" isPending={isPending} onFile={send} />
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {isPending && "Sending your receipt"}
      </p>
      <FormError>{error}</FormError>
      <p className="text-sm text-muted-foreground">
        Lay it flat in good light with all of it in the picture. Nothing goes in your inventory until you have
        checked it.
      </p>
    </div>
  );
}
