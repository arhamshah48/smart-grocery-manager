import "server-only";
import { LoadError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { Household } from "@/services/households/household-service";
import { describeActivity } from "./describe-activity";

export interface ActivityEntry {
  id: string;
  actorName: string;
  summary: string;
  createdAt: string;
}

export async function listActivity(
  { id: householdId, locale }: Pick<Household, "id" | "locale">,
  { limit, page = 1 }: { limit: number; page?: number },
): Promise<{ entries: ActivityEntry[]; hasMore: boolean }> {
  const supabase = await createClient();
  const from = (page - 1) * limit;
  // One extra row shows whether there is another page.
  const { data, error } = await supabase
    .from("activity_logs")
    .select("id, actor_name, action, details, created_at")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + limit);
  if (error) throw new LoadError("activity", error);

  return {
    entries: data.slice(0, limit).map((row) => ({
      id: row.id,
      actorName: row.actor_name,
      summary: describeActivity(row.action, row.details, locale),
      createdAt: row.created_at,
    })),
    hasMore: data.length > limit,
  };
}
