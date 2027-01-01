import { supabaseSecretKey } from "@/lib/env";

const TIMEOUT_MS = 8_000;

/** Gives up on a Supabase that has stopped answering, so people see an error rather than a frozen page. */
export const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
};

/** The requests Supabase limits by address. Only these may carry the secret key. */
const LIMITED_BY_ADDRESS = /^\/auth\/v1\/(token|signup|recover|resend|verify)$/;

/**
 * Tells Supabase who is really asking, so that one person's failed sign-ins don't lock out everyone.
 * It only listens to a secret key. That key could read everything, so it goes on these few requests
 * and nowhere else, and never on one for data. Without the key this changes nothing.
 */
export function fetchForwarding(address: string | undefined): typeof fetch {
  const secretKey = supabaseSecretKey();
  if (!secretKey || !address) return fetchWithTimeout;
  return (input, init) => {
    const request = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    if (!LIMITED_BY_ADDRESS.test(new URL(request).pathname)) return fetchWithTimeout(input, init);
    const headers = new Headers(init?.headers);
    headers.set("apikey", secretKey);
    headers.set("sb-forwarded-for", address);
    // The client repeats its own key here. A person's token never goes with these requests.
    headers.delete("authorization");
    return fetchWithTimeout(input, { ...init, headers });
  };
}

/** The visitor's address. Vercel replaces this header, so nobody can choose what it says there. */
export function visitorAddress(headers: Headers): string | undefined {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
}
