"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { requireUser } from "@/services/auth/session";
import { markRead } from "@/services/notifications/notification-service";

const keysSchema = z.array(z.string().min(1).max(120)).max(200);

export async function markReadAction(householdId: unknown, keys: unknown): Promise<ActionResult> {
  await requireUser();
  const household = parseInput(idSchema, householdId);
  if (!household.ok) return household;
  const parsed = parseInput(keysSchema, keys);
  if (!parsed.ok) return parsed;
  const result = await markRead(household.data, parsed.data);
  if (result.ok) refresh();
  return result;
}
