import type { Metadata } from "next";
import Link from "next/link";
import { ActivityList } from "@/components/household/activity-list";
import { InvitationList } from "@/components/household/invitation-list";
import { InviteDialog } from "@/components/household/invite-dialog";
import { LeaveHousehold } from "@/components/household/leave-household";
import { MemberList } from "@/components/household/member-list";
import { PageHeader, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { canManageHousehold } from "@/lib/permissions/roles";
import { formatDate } from "@/lib/utilities/dates";
import { listActivity } from "@/services/activity/activity-service";
import { requireHousehold } from "@/services/households/household-service";
import { listPendingInvitations } from "@/services/households/invitation-service";
import { listMembers } from "@/services/households/member-service";

export const metadata: Metadata = { title: "Household" };

export default async function HouseholdPage() {
  const household = await requireHousehold();
  const canManage = canManageHousehold(household.role);
  const [members, invitations, activity] = await Promise.all([
    listMembers(household.id),
    canManage ? listPendingInvitations(household.id) : [],
    listActivity(household.id, { limit: 5 }),
  ]);
  const isOnlyOwner =
    household.role === "owner" && members.filter(({ role }) => role === "owner").length === 1;

  return (
    <>
      <PageHeader
        title={household.name}
        description={members.length === 1 ? "Just you so far" : `${members.length} people`}
        action={canManage && <InviteDialog householdId={household.id} myRole={household.role} />}
      />
      <Shelf title="People">
        <MemberList
          members={members.map(({ id, name, role }) => ({ id, name, role }))}
          myMemberId={household.memberId}
          myRole={household.role}
        />
      </Shelf>
      {invitations.length > 0 && (
        <Shelf title="Invitations" description="Waiting to be accepted.">
          <InvitationList
            myRole={household.role}
            invitations={invitations.map(({ id, email, role, expiresAt, isExpired }) => ({
              id,
              email,
              role,
              status: `${isExpired ? "Expired" : "Expires"} ${formatDate(new Date(expiresAt), household)}`,
            }))}
          />
        </Shelf>
      )}
      <Shelf
        title="Activity"
        action={
          activity.hasMore && (
            <Button asChild variant="link" size="inline">
              <Link href="/household/activity">See all activity</Link>
            </Button>
          )
        }
      >
        <ActivityList entries={activity.entries} regional={household} />
      </Shelf>
      <Shelf title="Leave" description="Other people keep their access.">
        {isOnlyOwner ? (
          <p className="max-w-prose text-muted-foreground">
            You&apos;re the only owner, so you can&apos;t leave yet. Make someone else an owner first, or
            delete the household in{" "}
            <Button asChild variant="link" size="inline" className="text-base">
              <Link href="/settings/household">household settings</Link>
            </Button>
            .
          </p>
        ) : (
          <LeaveHousehold memberId={household.memberId} householdName={household.name} />
        )}
      </Shelf>
    </>
  );
}
