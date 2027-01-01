"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/errors";
import { deleteAccountSchema, updateProfileSchema } from "@/lib/validation/auth";
import { parseInput } from "@/lib/validation/parse";
import { deleteAccount } from "@/services/account/account-service";
import { requireUser } from "@/services/auth/session";
import { updateDisplayName } from "@/services/profiles/profile-service";

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseInput(updateProfileSchema, input);
  if (!parsed.ok) return parsed;
  const result = await updateDisplayName(user.id, parsed.data.displayName);
  if (result.ok) refresh();
  return result;
}

export async function deleteAccountAction(input: unknown): Promise<ActionResult | void> {
  const user = await requireUser();
  const parsed = parseInput(deleteAccountSchema, input);
  if (!parsed.ok) return parsed;
  const result = await deleteAccount(user.id, parsed.data.password);
  if (!result.ok) return result;
  redirect("/login?notice=account-deleted");
}
