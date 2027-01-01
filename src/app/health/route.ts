import { NextResponse } from "next/server";
import { missingEnv, supabaseEnv } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/fetch";

/** For an uptime monitor: whether the app runs and reaches its database service. Says nothing else. */
export async function GET() {
  const isWorking = missingEnv().length === 0 && (await reachesSupabase());
  return NextResponse.json(
    { ok: isWorking },
    { status: isWorking ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}

async function reachesSupabase(): Promise<boolean> {
  const { url, publishableKey } = supabaseEnv();
  try {
    // Answers without an account, and passes the same gateway as everything else.
    const response = await fetchWithTimeout(`${url}/auth/v1/health`, { headers: { apikey: publishableKey } });
    return response.ok;
  } catch {
    return false;
  }
}
