import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/env";
import { isUnavailable } from "@/lib/errors";
import { fetchForwarding, visitorAddress } from "./fetch";

export type SessionState = "signed-in" | "signed-out" | "unknown";

/**
 * Refreshes the session and passes it on to both the page and the browser.
 * The returned response carries the new cookies, so use it, or copy them with `redirectWithSession`.
 */
export async function refreshSession(request: NextRequest) {
  const { url, publishableKey } = supabaseEnv();
  // Built again after cookies change, so the page sees the refreshed session.
  const buildResponse = () => NextResponse.next({ request: { headers: new Headers(request.headers) } });
  let response = buildResponse();

  const supabase = createServerClient(url, publishableKey, {
    global: { fetch: fetchForwarding(visitorAddress(request.headers)) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = buildResponse();
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        // Keeps a CDN from storing one person's session and serving it to someone else.
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Nothing may run between creating the client and this call, or sessions can be lost.
  const { data, error } = await supabase.auth.getClaims();

  let state: SessionState = "signed-out";
  if (data?.claims) state = "signed-in";
  // An outage must not look like being signed out.
  else if (error && isUnavailable(error)) state = "unknown";

  return { response, state };
}

export function redirectWithSession(target: URL, response: NextResponse) {
  const redirect = NextResponse.redirect(target);
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = response.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}
