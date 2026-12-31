import type { Route } from "next";
import { PageHeader } from "@/components/layout/page";
import { TabNav } from "@/components/layout/tab-nav";

const WAYS: { href: Route; label: string }[] = [
  { href: "/inventory/new", label: "Type" },
  { href: "/inventory/scan", label: "Scan" },
  { href: "/inventory/receipts", label: "Receipt" },
];

/** The three ways in share one header, so switching between them is one tap. */
export function AddGroceriesHeader({ canChange, description }: { canChange: boolean; description: string }) {
  if (!canChange) {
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
      <TabNav label="Ways to add groceries" tabs={WAYS} />
    </>
  );
}
