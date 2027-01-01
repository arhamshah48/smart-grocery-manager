"use client";

import { useState, useTransition } from "react";
import { attempt } from "@/lib/attempt";
import type { ActionResult } from "@/lib/errors";

/** For buttons that do one thing without a form. Says what went wrong instead of throwing. */
export function useRunAction() {
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  /** An action returns nothing when it ends by going to another page. */
  const run = <T>(action: () => Promise<ActionResult<T> | void>, onSuccess?: (data: T) => void) => {
    if (isPending) return;
    setError(undefined);
    startTransition(async () => {
      const result = await attempt(action);
      if (!result) return;
      if (!result.ok) return setError(Object.values(result.fieldErrors ?? {})[0] ?? result.message);
      onSuccess?.(result.data);
    });
  };
  return { run, isPending, error };
}
