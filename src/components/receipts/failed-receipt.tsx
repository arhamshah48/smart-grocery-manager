"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ReceiptFailure } from "@/services/receipts/receipt-service";
import { ReadReceipt } from "./read-receipt";

const REASONS: Record<ReceiptFailure, string> = {
  unreadable:
    "There was no text we could make out. A flatter, brighter photo usually fixes it. Delete this one and add the new one.",
  file_missing: "The file didn't arrive. Delete this receipt and add it again.",
  reader_failed: "Something went wrong while reading it. The receipt is safe, so you can try again.",
};

export function FailedReceipt({ receiptId, reason }: { receiptId: string; reason: ReceiptFailure }) {
  const [isRetrying, setIsRetrying] = useState(false);
  if (isRetrying) return <ReadReceipt receiptId={receiptId} />;
  return (
    <div className="grid max-w-md justify-items-start gap-4">
      <p>{REASONS[reason]}</p>
      <div className="flex flex-wrap gap-2">
        {reason === "reader_failed" && <Button onClick={() => setIsRetrying(true)}>Try again</Button>}
        <Button asChild variant="secondary">
          <Link href="/inventory/new">Type it in instead</Link>
        </Button>
      </div>
    </div>
  );
}
