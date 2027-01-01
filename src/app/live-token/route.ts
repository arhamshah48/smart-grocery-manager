import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/auth/session";

/**
 * The signed-in person's own short-lived token, which the browser needs to listen for changes.
 * It is the token that is in their cookie already, and it gives no access they don't have.
 */
export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new NextResponse(null, { status: 403 });
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return new NextResponse(null, { status: 401 });
  return NextResponse.json(
    { token: data.session.access_token, expiresAt: data.session.expires_at },
    { headers: { "Cache-Control": "no-store" } },
  );
}
