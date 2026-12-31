import type { Route } from "next";
import { PageHeader } from "@/components/layout/page";
import { TabNav } from "@/components/layout/tab-nav";
import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
import type { Household } from "@/services/households/household-service";

const WAYS: { href: Route; label: string; showsMoney?: true }[] = [
  { href: "/inventory/new", label: "Type" },
  { href: "/inventory/scan", label: "Scan" },
  { href: "/inventory/receipts", label: "Receipt", showsMoney: true },
];

/** The ways in share one header, so switching between them is one tap. */
export function AddGroceriesHeader({
  household,
  description,
}: {
  household: Pick<Household, "role" | "moneyMinRole">;
  description: string;
}) {
  if (!canChangeGroceries(household.role)) {
    return (
      <PageHeader
        title="Add groceries"
        description="Viewers can't add groceries. An administrator can change your role."
      />
    );
  }
  return (
    <>
      <PageHeader title="Add groceries" description={description} />
      <TabNav
        label="Ways to add groceries"
        tabs={WAYS.filter(({ showsMoney }) => !showsMoney || canSeeMoney(household))}
      />
    </>
  );
}
