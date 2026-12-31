import type { Metadata, Route } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AcceptInvitation } from "@/components/household/accept-invitation";
import { Button } from "@/components/ui/button";
import { ROLE_DESCRIPTIONS, ROLE_PHRASES } from "@/lib/permissions/roles";
import { invitationTokenSchema } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { previewInvitation } from "@/services/households/invitation-service";

export const metadata: Metadata = { title: "Invitation" };

export default async function InvitationPage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const user = await requireUser(`/invite/${token}` as Route);
  const invitation = invitationTokenSchema.safeParse(token).success ? await previewInvitation(token) : null;

  if (!invitation || invitation.status !== "pending") {
    const reason = {
      accepted: "It has already been used. If you used it, the household is on your dashboard.",
      expired: "It has expired. Ask the person who sent it for a new link.",
      missing: "It was cancelled or replaced. Ask the person who sent it for a new link.",
    }[invitation?.status === "accepted" || invitation?.status === "expired" ? invitation.status : "missing"];
    return (
      <>
        <AuthHeading title="This invitation doesn't work">{reason}</AuthHeading>
        <Button asChild className="justify-self-start">
          <Link href="/dashboard">Go to the dashboard</Link>
        </Button>
      </>
    );
  }

  const { householdName, inviterName, role, emailMatches } = invitation;
  if (!emailMatches) {
    return (
      <>
        <AuthHeading title="This invitation is for someone else">
          You&apos;re signed in as {user.email}, but the invitation was sent to a different address. Sign out,
          then open the link again with that account.
        </AuthHeading>
        <SignOutButton>Sign out</SignOutButton>
      </>
    );
  }

  return (
    <>
      <AuthHeading title={`Join ${householdName}`}>
        {inviterName ?? "Someone"} invited you as {ROLE_PHRASES[role]}. {ROLE_DESCRIPTIONS[role]}.
      </AuthHeading>
      <AcceptInvitation token={token} householdName={householdName} />
    </>
  );
}
