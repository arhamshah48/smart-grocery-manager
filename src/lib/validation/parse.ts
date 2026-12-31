import type { z } from "zod";
import { failure } from "@/lib/errors";

/** Checks what a server action received. The browser's own checks can be skipped, so these always run. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data } as const;

  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join(".");
    if (field) fieldErrors[field] ??= issue.message;
  }
  return failure("invalid", fieldErrors);
}
