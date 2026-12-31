import type { Route } from "next";
import { Button } from "@/components/ui/button";

/** The photo, small enough to work beside. A PDF is offered as a file. */
export function ReceiptPicture({ receiptId, fileType }: { receiptId: string; fileType: string }) {
  const address = `/inventory/receipts/${receiptId}/file` as Route;
  if (fileType === "application/pdf") {
    return (
      <Button asChild variant="secondary">
        <a href={address}>Download the PDF</a>
      </Button>
    );
  }
  return (
    <div className="grid gap-2">
      <div
        // Scrolls on its own, so it has to be reachable with a keyboard.
        tabIndex={0}
        role="group"
        aria-label="Photo of the receipt"
        className="max-h-72 overflow-auto rounded-container border border-border bg-canvas lg:max-h-[70dvh]"
      >
        {/* Next's image service would fetch it without the person's session, and keep a copy. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={address} alt="The receipt as it was photographed" className="w-full" />
      </div>
      <a
        href={address}
        target="_blank"
        className="justify-self-start text-sm text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary"
      >
        See it full size
      </a>
    </div>
  );
}
