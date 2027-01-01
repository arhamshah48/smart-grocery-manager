import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { type Household } from "@/services/households/household-service";
import { countUnread } from "@/services/notifications/notification-service";

const MOST = 99;

/** Shown at once without a number, which arrives when it has been worked out. */
export async function Bell({ household }: { household: Household }) {
  return <BellLink unread={await countUnread(household)} />;
}

export function BellLink({ unread = 0 }: { unread?: number }) {
  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-control transition-colors hover:bg-foreground/5 lg:size-9"
    >
      <BellIcon className="size-4.5 text-muted-foreground" aria-hidden />
      {unread > 0 && (
        <span
          key={unread}
          aria-hidden
          className="absolute top-1 right-0.5 min-w-4.5 animate-pop rounded-full bg-primary px-1 text-center text-[0.6875rem] leading-4.5 font-semibold text-primary-foreground figures lg:-top-0.5 lg:-right-0.5"
        >
          {unread > MOST ? `${MOST}+` : unread}
        </span>
      )}
    </Link>
  );
}
