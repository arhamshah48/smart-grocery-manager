"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** The shares as plain text, to paste into a message. */
export function CopySplit({ summary }: { summary: string }) {
  const [copied, setCopied] = useState<"yes" | "failed">();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className="grid justify-items-start gap-2">
      <Button onClick={copy}>
        {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied === "yes" ? "Copied" : "Copy to send"}
      </Button>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {copied === "failed" &&
          "Your browser blocked copying. Select the shares above and copy them yourself."}
      </p>
    </div>
  );
}
