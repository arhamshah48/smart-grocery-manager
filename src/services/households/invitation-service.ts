import "server-only";
import { siteUrl } from "@/lib/env";
import { type ActionResult, failureFrom, LoadError, success } from "@/lib/errors";
import type { HouseholdRole } from "@/lib/permissions/roles";
import { createClient } from "@/lib/supabase/server";
import type { InviteInput } from "@/lib/validation/households";
import type { CurrentUser } from "@/services/auth/session";
import { emailSender } from "@/services/email/email-sender";
import { invitationEmail } from "@/services/email/invitation-email";
import { getDisplayName } from "@/services/profiles/profile-service";

export interface PendingInvitation {
  id: string;
  email: string;
  role: HouseholdRole;
  expiresAt: string;
  isExpired: boolean;
}

export interface InvitationPreview {
  householdName: string;
  inviterName: string | null;
  role: HouseholdRole;
  status: "pending" | "expired" | "accepted";
  emailMatches: boolean;
}

export async function listPendingInvitations(householdId: string): Promise<PendingInvitation[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_invitations")
    .select("id, email, role, expires_at")
    .eq("household_id", householdId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new LoadError("invitations", error);

  const now = Date.now();
  return data.map((row) => ({
    id: row.id,
    email: row.email,
    role: row.role,
    expiresAt: row.expires_at,
    isExpired: Date.parse(row.expires_at) <= now,
  }));
}

/**
 * Emails the link when the app can send email, and returns it either way, because an email can go
 * missing. Only a hash of it is stored, so it can't be shown again later.
 */
export async function createInvitation(
  user: CurrentUser,
  householdId: string,
  { email, role }: InviteInput,
): Promise<ActionResult<{ link: string; isEmailed: boolean }>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("create_household_invitation", { p_household_id: householdId, p_email: email, p_role: role })
    .single();
  if (error) return failureFrom("invitations.create", error);
  const link = `${siteUrl()}/invite/${data.token}`;
  return success({ link, isEmailed: await emailInvitation(user, householdId, email, link) });
}

/** The invitation exists by now, so a problem here only means that someone sends the link themselves. */
async function emailInvitation(user: CurrentUser, householdId: string, to: string, link: string) {
  const send = emailSender();
  if (!send) return false;
  const supabase = await createClient();
  const [household, inviterName] = await Promise.all([
    supabase.from("households").select("name").eq("id", householdId).single(),
    getDisplayName(user.id).catch(() => undefined),
  ]);
  if (!household.data || !inviterName) return false;
  return send(invitationEmail({ to, link, householdName: household.data.name, inviterName }));
}

export async function revokeInvitation(invitationId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_household_invitation", { p_invitation_id: invitationId });
  return error ? failureFrom("invitations.revoke", error) : success();
}

export async function previewInvitation(token: string): Promise<InvitationPreview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("preview_household_invitation", { p_token: token })
    .maybeSingle();
  if (error) throw new LoadError("invitation", error);
  if (!data) return null;
  return {
    householdName: data.household_name,
    // Generated types can't express that this is null once the inviter's account is gone.
    inviterName: data.inviter_name as string | null,
    role: data.role,
    status: data.status as InvitationPreview["status"],
    emailMatches: data.email_matches,
  };
}
