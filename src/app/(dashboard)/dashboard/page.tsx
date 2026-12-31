import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivityList } from "@/components/household/activity-list";
import { InviteDialog } from "@/components/household/invite-dialog";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PLANNED_MODULES } from "@/constants/navigation";
import { canManageHousehold, ROLE_LABELS } from "@/lib/permissions/roles";
import { formatDay } from "@/lib/utilities/dates";
import { listActivity } from "@/services/activity/activity-service";
import { requireHousehold } from "@/services/households/household-service";
import { listMembers } from "@/services/households/member-service";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const household = await requireHousehold();
  const [members, activity] = await Promise.all([
    listMembers(household.id),
    listActivity(household.id, { limit: 5 }),
  ]);
  const isAlone = members.length === 1;

  return (
    <>
      <PageHeader title={formatDay(new Date(), household)} description={household.name} />
      <Shelf
        title="People"
        action={
          <Button asChild variant="link" size="inline">
            <Link href="/household">{canManageHousehold(household.role) ? "Manage" : "View household"}</Link>
          </Button>
        }
      >
        <ul className="flex flex-wrap gap-x-8 gap-y-4">
          {members.map(({ id, name, role }) => (
            <li key={id} className="flex min-w-0 items-center gap-3">
              <Avatar name={name} className="size-9" />
              <span className="grid min-w-0">
                <span className="truncate font-medium">{name}</span>
                <span className="text-sm text-muted-foreground">{ROLE_LABELS[role]}</span>
              </span>
            </li>
          ))}
        </ul>
        {isAlone && canManageHousehold(household.role) && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-container bg-accent px-5 py-4 text-accent-foreground">
            <p>You&apos;re the only one here. Invite the people you share a kitchen with.</p>
            <InviteDialog householdId={household.id} myRole={household.role} />
          </div>
        )}
      </Shelf>
      <Shelf
        title="Recent activity"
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
      <Shelf title="Coming next" description="These parts aren't built yet.">
        <RowList>
          {PLANNED_MODULES.map(({ href, label, icon: Icon, planned }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted"
              >
                <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="grid min-w-0 flex-1">
                  <span className="font-medium">{label}</span>
                  <span className="text-sm text-muted-foreground">{planned?.summary}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </RowList>
      </Shelf>
    </>
  );
}
