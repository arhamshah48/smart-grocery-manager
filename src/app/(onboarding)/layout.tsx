import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { UserMenu } from "@/components/layout/user-menu";
import { requireUser } from "@/services/auth/session";
import { getDisplayName } from "@/services/profiles/profile-service";

/** For signed-in people who may not belong to a household yet, so it has no household navigation. */
export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const name = await getDisplayName(user.id);

  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between gap-4 px-5 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-10">
        <Logo />
        <UserMenu name={name} email={user.email} isCompact />
      </header>
      <main className="mx-auto grid max-w-md settle-in gap-7 px-5 pt-[8dvh] pb-16">{children}</main>
    </div>
  );
}
