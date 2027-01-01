"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/errors";
import { safeNextPath } from "@/lib/utilities/paths";
import { emailOnlySchema, signInSchema, signUpSchema, updatePasswordSchema } from "@/lib/validation/auth";
import { parseInput } from "@/lib/validation/parse";
import * as auth from "@/services/auth/auth-service";

export async function signInAction(
  input: unknown,
  next?: string,
  captcha?: unknown,
): Promise<ActionResult | void> {
  const parsed = parseInput(signInSchema, input);
  if (!parsed.ok) return parsed;
  const result = await auth.signIn(parsed.data, captchaToken(captcha));
  if (!result.ok) return result;
  redirect(safeNextPath(next));
}

export async function signUpAction(
  input: unknown,
  next?: string,
  captcha?: unknown,
): Promise<ActionResult | void> {
  const parsed = parseInput(signUpSchema, input);
  if (!parsed.ok) return parsed;
  const target: Route = safeNextPath(next);
  const result = await auth.signUp(parsed.data, target, captchaToken(captcha));
  if (!result.ok) return result;
  // Projects that don't confirm addresses sign people in straight away.
  if (!result.data.needsConfirmation) redirect(target);
  return { ok: true, data: undefined };
}

export async function resendConfirmationAction(
  email: unknown,
  next?: string,
  captcha?: unknown,
): Promise<ActionResult> {
  const parsed = parseInput(emailOnlySchema, { email });
  if (!parsed.ok) return parsed;
  return auth.resendConfirmation(parsed.data.email, safeNextPath(next), captchaToken(captcha));
}

export async function requestPasswordResetAction(input: unknown, captcha?: unknown): Promise<ActionResult> {
  const parsed = parseInput(emailOnlySchema, input);
  if (!parsed.ok) return parsed;
  return auth.requestPasswordReset(parsed.data.email, captchaToken(captcha));
}

export async function updatePasswordAction(
  input: unknown,
): Promise<ActionResult<{ signedOutElsewhere: boolean }>> {
  const parsed = parseInput(updatePasswordSchema, input);
  if (!parsed.ok) return parsed;
  return auth.updatePassword(parsed.data.password);
}

export async function signOutAction(scope: "local" | "global"): Promise<ActionResult | void> {
  const result = await auth.signOut(scope === "global" ? "global" : "local");
  if (!result.ok) return result;
  redirect("/login");
}

/** Supabase checks it with Cloudflare. Anything that isn't one is left out, and refused there. */
function captchaToken(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 2048 ? value : undefined;
}
