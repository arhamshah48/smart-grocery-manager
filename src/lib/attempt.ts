import type { ActionResult } from "@/lib/errors";

/**
 * Runs a server action, and answers like one when the request never arrived, for example without
 * a connection. Otherwise the whole page would be replaced by an error.
 */
export async function attempt<R extends ActionResult<unknown> | void>(
  action: () => Promise<R>,
): Promise<R | Extract<ActionResult, { ok: false }>> {
  try {
    return await action();
  } catch (error) {
    // Next.js uses this error to change page.
    if (isRedirect(error)) throw error;
    return {
      ok: false,
      code: "unavailable",
      message: "We can't reach the server. Check your connection and try again.",
    };
  }
}

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String(error.digest).startsWith("NEXT_REDIRECT")
  );
}
