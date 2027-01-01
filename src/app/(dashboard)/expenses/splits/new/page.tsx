import type { Metadata } from "next";
import Link from "next/link";
import { MoneyHidden } from "@/components/household/money-hidden";
import { PageHeader } from "@/components/layout/page";
import { SplitForm } from "@/components/splits/split-form";
import { Button } from "@/components/ui/button";
import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
import { todayIn } from "@/lib/utilities/calendar";
import { requireHousehold } from "@/services/households/household-service";
import { listMembers } from "@/services/households/member-service";

export const metadata: Metadata = { title: "Split a bill" };

/** Reading a long bill can take a while, and it happens in an action of this page. */
export const maxDuration = 60;

export default async function SplitBillPage() {
  const household = await requireHousehold();
  if (!canSeeMoney(household)) return <MoneyHidden title="Split a bill" household={household} />;
  if (!canChangeGroceries(household.role)) {
    return (
      <PageHeader
        title="Split a bill"
        description="Viewers can't split bills. An administrator can change your role."
      />
    );
  }
  const members = await listMembers(household.id);
  if (members.length < 2) {
    return (
      <PageHeader
        title="Split a bill"
        description="You're the only one in your household. Invite the people you share bills with first."
        action={
          <Button asChild>
            <Link href="/household">Go to your household</Link>
          </Button>
        }
      />
    );
  }
  return (
    <>
      <PageHeader
        title="Split a bill"
        description="Add a photo, check the total, and choose who shares it."
      />
      <SplitForm
        members={members.map(({ userId, name }) => ({ id: userId, name }))}
        today={todayIn(household.timezone)}
        currencyCode={household.currencyCode}
        locale={household.locale}
      />
    </>
  );
}
