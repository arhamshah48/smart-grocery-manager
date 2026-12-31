import "server-only";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import type { HouseholdRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";

export interface Member {
  id: string;
  userId: string;
  name: string;
  role: HouseholdRole;
}

export async function listMembers(householdId: string): Promise<Member[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .select("id, role, user_id, profile:profiles!inner (display_name)")
    .eq("household_id", householdId)
    .order("role", { ascending: false })
    .order("created_at");
  if (error) throw new LoadError("members", error);
  return data.map((row) => ({
    id: row.id,
    userId: row.user_id,
    name: row.profile.display_name,
    role: row.role,
  }));
}

export async function changeMemberRole(memberId: string, role: HouseholdRole): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_household_member_role", {
    p_member_id: memberId,
    p_role: role,
  });
  return error ? failureFrom("members.changeRole", error) : success();
}

/** Removes someone else, or lets the signed-in user leave when the membership is their own. */
export async function removeMember(memberId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_household_member", { p_member_id: memberId });
  return error ? failureFrom("members.remove", error) : success();
}
