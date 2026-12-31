"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import {
  type DefaultValues,
  type FieldValues,
  type Path,
  type RegisterOptions,
  useForm,
} from "react-hook-form";
import type { z } from "zod";
import type { ActionResult, ErrorCode } from "@/lib/errors";

interface Options<TInput extends FieldValues, TOutput, TData> {
  schema: z.ZodType<TOutput, TInput>;
  defaultValues: DefaultValues<NoInfer<TInput>>;
  /** Returns nothing when it ends by going to another page. */
  action: (values: TOutput) => Promise<ActionResult<TData> | void>;
  onSuccess?: (data: TData, values: TOutput) => void;
}

/**
 * A form that checks itself in the browser, sends its values to a server action, and shows
 * whatever the server says next to the right field.
 */
export function useActionForm<TInput extends FieldValues, TOutput, TData>({
  schema,
  defaultValues,
  action,
  onSuccess,
}: Options<TInput, TOutput, TData>) {
  const form = useForm<TInput, unknown, TOutput>({ resolver: zodResolver(schema), defaultValues });
  const [failure, setFailure] = useState<{ code: ErrorCode; message: string }>();
  const [isPending, startTransition] = useTransition();

  const onSubmit = form.handleSubmit((values) => {
    if (isPending) return;
    setFailure(undefined);
    startTransition(async () => {
      let result: ActionResult<TData> | void;
      try {
        result = await action(values);
      } catch (error) {
        // Next.js uses this error to change page. Everything else means the request never arrived.
        if (isRedirect(error)) throw error;
        setFailure({
          code: "unavailable",
          message: "We can't reach the server. Check your connection and try again.",
        });
        return;
      }
      if (!result) return;
      if (result.ok) {
        onSuccess?.(result.data, values);
        return;
      }
      const fieldErrors = Object.entries(result.fieldErrors ?? {});
      for (const [field, message] of fieldErrors) {
        form.setError(field as Path<TInput>, { message }, { shouldFocus: true });
      }
      if (fieldErrors.length === 0) setFailure({ code: result.code, message: result.message });
    });
  });

  const fieldError = (field: Path<TInput>) => {
    const { error } = form.getFieldState(field, form.formState);
    return error?.message;
  };

  // The starting value goes into the page itself. Otherwise fields stay empty, and menus show
  // their first option, until the script has loaded.
  const register = (field: Path<TInput>, options?: RegisterOptions<TInput>) => ({
    ...form.register(field, options),
    defaultValue: (defaultValues as Record<string, string | number | undefined>)[field],
  });

  return { form, register, onSubmit, isPending, failure, fieldError };
}

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String(error.digest).startsWith("NEXT_REDIRECT")
  );
}
