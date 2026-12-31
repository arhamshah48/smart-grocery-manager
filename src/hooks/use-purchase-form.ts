"use client";

import { type BaseSyntheticEvent, useRef } from "react";
import type { DefaultValues, UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import type { PurchaseInput, PutAwayDetails } from "@/lib/validation/purchases";
import { useActionForm } from "./use-action-form";

interface Options<TOutput, TData> {
  schema: z.ZodType<TOutput, PurchaseInput>;
  defaultValues: DefaultValues<PurchaseInput>;
  action: (values: TOutput, options: { allowDuplicate: boolean }) => Promise<ActionResult<TData> | void>;
  onSuccess?: (data: TData, values: TOutput) => void;
}

/**
 * Receipts, shopping lists and purchases typed by hand are the same form underneath. All three
 * are stopped once when they look like a purchase that was already saved.
 */
export function usePurchaseForm<TOutput extends PutAwayDetails, TData>({
  action,
  ...options
}: Options<TOutput, TData>) {
  /** Set after someone has been told that it looks like one they already saved. */
  const allowDuplicate = useRef(false);
  const { onSubmit, ...rest } = useActionForm({
    ...options,
    action: (values: TOutput) => action(values, { allowDuplicate: allowDuplicate.current }),
  });
  return {
    ...rest,
    onSubmit: (event: BaseSyntheticEvent) => {
      allowDuplicate.current = false;
      return onSubmit(event);
    },
    onSaveAnyway: () => {
      allowDuplicate.current = true;
      void onSubmit();
    },
  };
}

/** What the shared parts of these forms need. They only read what all three have. */
export interface PurchaseFormParts {
  form: UseFormReturn<PurchaseInput, unknown, PutAwayDetails>;
  register: ReturnType<typeof useActionForm<PurchaseInput, PutAwayDetails, unknown>>["register"];
  fieldError: ReturnType<typeof useActionForm<PurchaseInput, PutAwayDetails, unknown>>["fieldError"];
}
