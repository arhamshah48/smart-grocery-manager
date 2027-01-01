import { idSchema } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { findListPrices } from "@/services/prices/price-service";

/** Asked for after the list is on the screen, because another service has to answer first. */
export async function GET(_: Request, { params }: RouteContext<"/shopping/[listId]/prices">) {
  await requireUser();
  const listId = idSchema.safeParse((await params).listId);
  const headers = { "Cache-Control": "no-store" };
  if (!listId.success) return Response.json({}, { status: 404, headers });
  const result = await findListPrices(await requireHousehold(), listId.data);
  if (result.ok) return Response.json(result.data, { headers });
  const status = { rate_limited: 429, not_found: 404 }[result.code as string] ?? 503;
  return Response.json({}, { status, headers });
}
