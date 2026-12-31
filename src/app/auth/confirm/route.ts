import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath, withNext } from "@/lib/utilities/paths";
import { verifyEmailLink } from "@/services/auth/auth-service";

const LINK_TYPES: readonly EmailOtpType[] = ["email", "signup", "recovery", "email_change"];

/**
 * Where links in our emails lead. Our own templates send `token_hash`, which works on any device.
 * Supabase's default templates send `code`, which only works in the browser that asked for it.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const type = LINK_TYPES.find((candidate) => candidate === searchParams.get("type"));
  const tokenHash = searchParams.get("token_hash");
  const code = searchParams.get("code");

  const next = type === "recovery" ? "/reset-password" : safeNextPath(nextFrom(searchParams));
  const link = tokenHash && type ? { tokenHash, type } : code ? { code } : null;

  if (link) {
    const result = await verifyEmailLink(link);
    if (result.ok) return NextResponse.redirect(new URL(next, request.url));
  }

  const isRecovery = next === "/reset-password";
  const target = new URL(isRecovery ? "/forgot-password" : withNext("/login", next), request.url);
  target.searchParams.set("notice", "link-expired");
  return NextResponse.redirect(target);
}

/** Our templates pass the whole return address as `redirect_to`, with `next` inside it. */
function nextFrom(searchParams: URLSearchParams): string | null {
  const direct = searchParams.get("next");
  if (direct) return direct;
  const redirectTo = searchParams.get("redirect_to");
  if (!redirectTo || !URL.canParse(redirectTo)) return null;
  return new URL(redirectTo).searchParams.get("next");
}
