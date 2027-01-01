import type { Route } from "next";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page";
import { TabNav } from "@/components/layout/tab-nav";

const TABS: { href: Route; label: string }[] = [
  { href: "/settings", label: "You" },
  { href: "/settings/household", label: "Household" },
  { href: "/settings/groceries", label: "Groceries" },
  { href: "/settings/food", label: "What we eat" },
];

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader title="Settings" />
      <TabNav label="Settings" tabs={TABS} />
      {children}
    </>
  );
}
