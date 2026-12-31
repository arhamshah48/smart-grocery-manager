"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { readReceiptAction } from "@/app/(dashboard)/inventory/receipts/actions";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";

const CHECK_AGAIN_MS = 3_000;

/** Has the server read the receipt. When it is done, the page replaces this with the result. */
export function ReadReceipt({ receiptId }: { receiptId: string }) {
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (error) return;
    let isGone = false;
    let timer: number | undefined;
    const read = async () => {
      try {
        const result = await readReceiptAction(receiptId);
        if (isGone || result.ok) return;
        // Another tab or person is reading it. Ask again until it is done, or they have given up.
        if (result.code === "receipt_not_waiting") timer = window.setTimeout(read, CHECK_AGAIN_MS);
        else setError(result.message);
      } catch {
        if (!isGone) setError("We can't reach the server. Check your connection and try again.");
      }
    };
    // Waits a moment, so React's extra run in development doesn't start a second reading.
    timer = window.setTimeout(read, 0);
    return () => {
      isGone = true;
      window.clearTimeout(timer);
    };
  }, [receiptId, error]);

  if (error) {
    return (
      <div className="grid max-w-md justify-items-start gap-4">
        <FormError>{error}</FormError>
        <Button onClick={() => setError(undefined)}>Try again</Button>
      </div>
    );
  }
  return (
    <div role="status" className="flex items-center gap-3">
      <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-primary" />
      <div>
        <p className="font-medium">Reading your receipt</p>
        <p className="text-sm text-muted-foreground">
          This takes a few seconds. You can leave and come back.
        </p>
      </div>
    </div>
  );
}
