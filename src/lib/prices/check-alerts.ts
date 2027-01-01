/** Asks the server to look up watched prices that are due. Says whether there is anything to show. */
export async function checkAlerts(): Promise<{ checked: number; dropped: number }> {
  const response = await fetch("/shopping/price-alerts/check", { method: "POST" });
  if (!response.ok) throw new Error("No prices");
  return (await response.json()) as { checked: number; dropped: number };
}
