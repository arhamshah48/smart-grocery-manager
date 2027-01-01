import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { checkPriceAlerts } from "@/services/prices/price-alert-service";

/** Not a server action, because those wait for each other and this one can take a while. */
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return Response.json({}, { status: 403, headers });
  }
  await requireUser();
  const result = await checkPriceAlerts(await requireHousehold());
  if (result.ok) return Response.json(result.data, { headers });
  const status = { forbidden: 403, not_found: 404 }[result.code as string] ?? 503;
  return Response.json({}, { status, headers });
}
