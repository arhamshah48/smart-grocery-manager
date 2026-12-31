"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import type { PurchaseFormParts } from "@/hooks/use-purchase-form";
import type { ErrorCode } from "@/lib/errors";

interface SavePurchaseProps extends Pick<PurchaseFormParts, "form"> {
  label: string;
  isPending: boolean;
  failure?: { code: ErrorCode; message: string };
  onSaveAnyway: () => void;
  /** Another way out, next to the button. */
  children?: ReactNode;
}

/** The end of each of these forms: what went wrong, and the button. */
export function SavePurchase({ form, label, isPending, failure, onSaveAnyway, children }: SavePurchaseProps) {
  const { isSubmitted, isValid } = form.formState;
  return (
    <div className="grid justify-items-start gap-4 border-t border-border pt-6 lg:pl-62">
      <FormError>
        {failure?.message ?? (isSubmitted && !isValid && "Some answers are missing. They're marked above.")}
      </FormError>
      {failure?.code === "duplicate_purchase" && (
        <Button variant="secondary" isPending={isPending} onClick={onSaveAnyway}>
          It&apos;s a different purchase, save it
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isPending={isPending}>
          {label}
        </Button>
        {children}
      </div>
    </div>
  );
}
