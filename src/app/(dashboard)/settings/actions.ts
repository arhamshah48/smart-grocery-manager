"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/errors";
import { updateProfileSchema } from "@/lib/validation/auth";
import { parseInput } from "@/lib/validation/parse";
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
