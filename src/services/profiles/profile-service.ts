import "server-only";
import { cache } from "react";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export const getDisplayName = cache(async (userId: string): Promise<string> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("display_name").eq("id", userId).single();
  if (error) throw new LoadError("profile", error);
  return data.display_name;
});

export async function updateDisplayName(userId: string, displayName: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", userId)
    .select("id")
    .single();
  return error ? failureFrom("profiles.updateDisplayName", error) : success();
}
