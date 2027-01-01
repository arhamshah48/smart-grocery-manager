"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/errors";

/** For buttons that do one thing without a form. Says what went wrong instead of throwing. */
export function useRunAction() {
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const run = <T>(action: () => Promise<ActionResult<T>>, onSuccess?: (data: T) => void) => {
    if (isPending) return;
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) return setError(Object.values(result.fieldErrors ?? {})[0] ?? result.message);
        onSuccess?.(result.data);
      } catch {
        setError("We can't reach the server. Check your connection and try again.");
      }
    });
  };
  return { run, isPending, error };
}
