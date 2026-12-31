import Link from "next/link";
import type { ReactNode } from "react";
import { BottomBar } from "@/components/layout/bottom-bar";
import { HouseholdSwitcher } from "@/components/layout/household-switcher";
import { LogoMark } from "@/components/layout/logo";
import { NavList } from "@/components/layout/nav-list";
import { UserMenu } from "@/components/layout/user-menu";
import { requireUser } from "@/services/auth/session";
import { listMyHouseholds, requireHousehold } from "@/services/households/household-service";
import { getDisplayName } from "@/services/profiles/profile-service";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const [household, myHouseholds, name] = await Promise.all([
    requireHousehold(),
    listMyHouseholds(),
    getDisplayName(user.id),
  ]);
  const switcher = {
    current: { id: household.id, name: household.name },
    households: myHouseholds.map(({ id, name }) => ({ id, name })),
  };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-canvas p-3 lg:flex">
        <div className="mb-5 flex items-center gap-1">
          <Link
            href="/dashboard"
            aria-label="Smart Grocery Manager, dashboard"
            className="rounded-control p-1"
          >
            <LogoMark className="size-6.5" />
          </Link>
          <HouseholdSwitcher {...switcher} className="flex-1 justify-between px-1.5" />
        </div>
        <nav aria-label="Main">
          <NavList show="all" />
        </nav>
        <div className="mt-auto">
          <UserMenu name={name} email={user.email} />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-background px-2.5 pt-[env(safe-area-inset-top)] lg:hidden">
          <HouseholdSwitcher {...switcher} />
          <UserMenu name={name} email={user.email} isCompact />
        </header>
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto max-w-5xl px-5 pt-7 pb-[calc(10rem+env(safe-area-inset-bottom))] outline-none lg:px-10 lg:pt-10 lg:pb-16"
        >
          {children}
        </main>
      </div>
      <BottomBar />
    </div>
  );
}
