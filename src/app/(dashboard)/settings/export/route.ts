import { exportData, startExport } from "@/services/account/export-service";
import { requireUser } from "@/services/auth/session";

/** A file with everything this person can see in their households. */
export async function GET() {
  const user = await requireUser("/settings");
  const started = await startExport();
  if (!started.ok) {
    const status = started.code === "rate_limited" ? 429 : 503;
    return new Response(started.message, { status, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(await exportData(user), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="groceries.json"',
      "Cache-Control": "no-store",
    },
  });
}
