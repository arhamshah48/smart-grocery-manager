"use client";

import { Camera, FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { addReceiptAction } from "@/app/(dashboard)/inventory/receipts/actions";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { shrinkPhoto } from "@/lib/utilities/shrink-photo";
import { MAX_RECEIPT_BYTES } from "@/lib/validation/purchases";

export function UploadReceipt() {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  const send = (file: File | undefined) => {
    if (!file || isPending) return;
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

  const input = {
    type: "file",
    className: "hidden",
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      send(event.target.files?.[0]);
      // So choosing the same file again after an error counts as a change.
      event.target.value = "";
    },
  };
  return (
    <div className="grid max-w-md gap-4">
      <input {...input} ref={camera} aria-label="Photo" accept="image/*" capture="environment" />
      <input
        {...input}
        ref={picker}
        aria-label="Receipt file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
      />
      <div className="flex flex-wrap gap-2">
        {/* Only where there is a touch screen, because a computer would just open its files. */}
        <Button
          className="hidden pointer-coarse:inline-flex"
          isPending={isPending}
          onClick={() => camera.current?.click()}
        >
          {!isPending && <Camera aria-hidden />}
          Take a photo
        </Button>
        <Button
          variant="secondary"
          className="pointer-fine:border-primary pointer-fine:bg-primary pointer-fine:text-primary-foreground pointer-fine:hover:bg-primary-hover"
          isPending={isPending}
          onClick={() => picker.current?.click()}
        >
          {!isPending && <FileUp aria-hidden />}
          Choose a photo or PDF
        </Button>
      </div>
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
