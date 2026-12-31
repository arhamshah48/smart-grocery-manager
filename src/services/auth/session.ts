import "server-only";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isUnavailable, LoadError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { withNext } from "@/lib/utilities/paths";

export interface CurrentUser {
  id: string;
  email: string;
}

/** The signed-in user, from a token whose signature has been checked. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  // Don't sign people out because the server is briefly unreachable.
  if (error && isUnavailable(error)) throw new LoadError("session", error);
  if (!data?.claims) return null;
  return { id: data.claims.sub, email: data.claims.email ?? "" };
});

export async function requireUser(returnTo?: Route): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(returnTo ? withNext("/login", returnTo) : "/login");
  return user;
}
