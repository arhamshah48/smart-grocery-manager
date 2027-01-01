import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page";
import { TabNav } from "@/components/layout/tab-nav";
import { Button } from "@/components/ui/button";

const TABS: { href: Route; label: string }[] = [
  { href: "/kitchen-assistant", label: "Recipes" },
  { href: "/kitchen-assistant/ask", label: "Ask" },
];

export default function KitchenAssistantLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader
        title="Kitchen Assistant"
        action={
          <Button asChild variant="secondary">
            <Link href="/settings/food">What we eat</Link>
          </Button>
        }
      />
      <TabNav label="Kitchen Assistant" tabs={TABS} />
      {children}
    </>
  );
}
