/**
 * Logs where something failed and its error code, and nothing else. Messages and details from
 * Supabase can quote the row or address involved, so they stay out of the logs.
 */
export function logError(where: string, error: unknown): void {
  console.error(JSON.stringify({ level: "error", where, ...describe(error) }));
}

function describe(error: unknown) {
  if (typeof error !== "object" || error === null) return { type: typeof error };
  const { name, code, status } = error as { name?: unknown; code?: unknown; status?: unknown };
  return { name, code, status };
}
