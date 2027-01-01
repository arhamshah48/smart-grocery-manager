"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/errors";
import { idSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { foodRulesSchema } from "@/lib/validation/recipes";
import { requireUser } from "@/services/auth/session";
import { saveFoodRules } from "@/services/recipes/recipe-service";

export async function saveFoodRulesAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(foodRulesSchema, input);
  if (!parsed.ok) return parsed;
  const result = await saveFoodRules(id.data, parsed.data);
  if (result.ok) refresh();
  return result;
}
