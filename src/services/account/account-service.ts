import "server-only";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { deleteAllReceiptFiles } from "@/services/receipts/receipt-files";

export interface LeavingHouseholds {
  /** Nobody else is in these, so they are deleted with the account. */
  deleted: { id: string; name: string }[];
  /** Others use these, and this person is their only owner. */
  needOwner: { id: string; name: string }[];
}

/** What deleting this account would do to each household. The database works it out again itself. */
export async function householdsLeftBehind(userId: string): Promise<LeavingHouseholds> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .select("user_id, role, household:households!inner (id, name)");
  if (error) throw new LoadError("households", error);

  const mine = data.filter(({ user_id }) => user_id === userId);
  const others = (id: string) => data.filter((row) => row.household.id === id && row.user_id !== userId);
  return {
    deleted: mine.map(({ household }) => household).filter(({ id }) => others(id).length === 0),
    needOwner: mine
      .filter(({ role }) => role === "owner")
      .map(({ household }) => household)
      .filter(({ id }) => others(id).length > 0 && others(id).every(({ role }) => role !== "owner")),
  };
}

export async function deleteAccount(userId: string, password: string): Promise<ActionResult> {
  const supabase = await createClient();
  // Files can't be brought back, so everything else that could stop this comes first.
  const check = await supabase.rpc("check_my_password", { p_password: password });
  if (check.error) return failureFrom("account.checkPassword", check.error);
  if (!check.data) return wrongPassword();
  const { deleted, needOwner } = await householdsLeftBehind(userId);
  if (needOwner.length > 0) return failure("only_owner");
  for (const { id } of deleted) {
    const files = await deleteAllReceiptFiles(id);
    if (!files.ok) return files;
  }

  const { data, error } = await supabase.rpc("delete_my_account", { p_password: password });
  if (error) return failureFrom("account.delete", error);
  if (!data) return wrongPassword();
  // Supabase no longer knows this session. This takes it out of the browser too.
  await supabase.auth.signOut({ scope: "local" });
  return success();
}

const wrongPassword = () => failure("invalid", { password: "That isn't your password." });
