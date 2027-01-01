import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { BottomBar } from "@/components/layout/bottom-bar";
import { HouseholdSwitcher } from "@/components/layout/household-switcher";
import { LogoMark } from "@/components/layout/logo";
import { NavList } from "@/components/layout/nav-list";
import { UserMenu } from "@/components/layout/user-menu";
import { LiveUpdates } from "@/components/live/live-updates";
import { PriceWatch } from "@/components/shopping/price-watch";
import { Bell, BellLink } from "@/components/notifications/bell";
import { supabaseEnv } from "@/lib/env";
import { priceCityOf } from "@/constants/price-cities";
import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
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

  const bell = (
    <Suspense fallback={<BellLink />}>
      <Bell household={household} />
    </Suspense>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a
        href="#content"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] flex-col rounded-panel glass p-3 lg:flex">
        <div className="mb-5 flex items-center gap-1">
          <Link
            href="/dashboard"
            aria-label="Smart Grocery Manager, dashboard"
            className="rounded-control p-1"
          >
            <LogoMark />
          </Link>
          <HouseholdSwitcher {...switcher} className="flex-1 justify-between px-1.5" />
        </div>
        <nav aria-label="Main">
          <NavList show="all" />
        </nav>
        <div className="mt-auto flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <UserMenu name={name} email={user.email} />
          </div>
          {bell}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] lg:hidden">
          <div className="flex items-center justify-between gap-2 rounded-panel glass px-1.5 py-0.5">
            <HouseholdSwitcher {...switcher} />
            <div className="flex items-center">
              {bell}
              <UserMenu name={name} email={user.email} isCompact />
            </div>
          </div>
        </header>
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto max-w-5xl px-5 pt-6 pb-[calc(11rem+env(safe-area-inset-bottom))] outline-none lg:px-10 lg:pt-10 lg:pb-16"
        >
          {children}
        </main>
      </div>
      <BottomBar />
      {priceCityOf(household) && canChangeGroceries(household.role) && (
        <PriceWatch key={`prices-${household.id}`} />
      )}
      <LiveUpdates
        key={household.id}
        householdId={household.id}
        canSeeMoney={canSeeMoney(household)}
        {...supabaseEnv()}
      />
    </div>
  );
}
