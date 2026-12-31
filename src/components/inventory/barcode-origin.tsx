"use client";

import { useEffect, useRef } from "react";
import type { BarcodeAnswer } from "@/services/barcodes/barcode-service";

/** Says where the details came from, because that decides how closely to check them. */
export function BarcodeOrigin({ answer }: { answer: BarcodeAnswer }) {
  const message = useRef<HTMLDivElement>(null);
  // The scanner this replaces had the focus. Moving it here also reads the message out.
  useEffect(() => message.current?.focus(), []);

  return (
    <div ref={message} tabIndex={-1} className="grid max-w-md gap-1 outline-none">
      <p className="figures">{answer.barcode}</p>
      <p className="text-sm text-muted-foreground">
        {answer.from === "household" &&
          "Your household has added this before, so it's filled in the same way."}
        {answer.from === "open_food_facts" && (
          <>
            Product details from{" "}
            <a
              href={`https://world.openfoodfacts.org/product/${answer.barcode}`}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary"
            >
              Open Food Facts
            </a>
            , which anyone can edit. Check them against the package.
          </>
        )}
        {answer.from === "nowhere" &&
          "No one has listed this one yet. Fill it in once, and next time it's filled in for you."}
        {answer.from === "unreachable" &&
          "The product catalogue didn't answer. Fill it in yourself, and next time it's filled in for you."}
      </p>
    </div>
  );
}
