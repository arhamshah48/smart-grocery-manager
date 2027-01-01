import "server-only";
import type { EmailOtpType } from "@supabase/supabase-js";
import type { Route } from "next";
import { siteUrl } from "@/lib/env";
import { type ActionResult, failureFrom, success, toErrorCode } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import type { SignInInput, SignUpInput } from "@/lib/validation/auth";

/** Emailed links come back here first, then go on to `next`. */
function confirmUrl(next: Route): string {
  return `${siteUrl()}/auth/confirm?next=${encodeURIComponent(next)}`;
}

export async function signIn({ email, password }: SignInInput, captchaToken?: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
  return error ? failureFrom("auth.signIn", error) : success();
}

/** Never says that an address already has an account, so this can't be used to find out who does. */
export async function signUp(
  input: SignUpInput,
  next: Route,
  captchaToken?: string,
): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: { display_name: input.displayName }, emailRedirectTo: confirmUrl(next), captchaToken },
  });
  if (error && toErrorCode(error) === "account_exists") return success({ needsConfirmation: true });
  return error ? failureFrom("auth.signUp", error) : success({ needsConfirmation: data.session === null });
}

export async function resendConfirmation(
  email: string,
  next: Route,
  captchaToken?: string,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: confirmUrl(next), captchaToken },
  });
  return error ? failureFrom("auth.resendConfirmation", error) : success();
}

/** Succeeds whether or not the address has an account. */
export async function requestPasswordReset(email: string, captchaToken?: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: confirmUrl("/reset-password"),
    captchaToken,
  });
  return error ? failureFrom("auth.requestPasswordReset", error) : success();
}

/** Changes the password, then signs out every other device in case someone else knew the old one. */
export async function updatePassword(
  password: string,
): Promise<ActionResult<{ signedOutElsewhere: boolean }>> {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return failureFrom("auth.updatePassword", error);

  // The new password is already in use, so a problem here isn't a failure to change it.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
  if (signOutError) logError("auth.signOutOthers", signOutError);
  return success({ signedOutElsewhere: !signOutError });
}

export async function verifyEmailLink(
  link: { tokenHash: string; type: EmailOtpType } | { code: string },
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } =
    "code" in link
      ? await supabase.auth.exchangeCodeForSession(link.code)
      : await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
  return error ? failureFrom("auth.verifyEmailLink", error) : success();
}

export async function signOut(scope: "local" | "global"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope });
  return error ? failureFrom("auth.signOut", error) : success();
}
