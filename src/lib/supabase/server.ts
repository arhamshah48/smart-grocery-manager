import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { supabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import { fetchForwarding, visitorAddress } from "./fetch";

/** Acts as the signed-in user, so Row Level Security applies to everything it does. One per request. */
export const createClient = cache(async () => {
  const cookieStore = await cookies();
  const address = visitorAddress(await headers());
  const { url, publishableKey } = supabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    global: { fetch: fetchForwarding(address) },
    // Its own retries would keep people waiting for up to a minute. The error page has a retry button.
    db: { retry: false },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components can't write cookies. The proxy has already refreshed the session.
        }
      },
    },
  });
});
