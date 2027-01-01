import type { Metadata } from "next";
import { PageHeader, Shelf } from "@/components/layout/page";
import { MarkAllRead, NotificationList } from "@/components/notifications/notification-list";
import { requireHousehold } from "@/services/households/household-service";
import { listNotifications } from "@/services/notifications/notification-service";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const household = await requireHousehold();
  const notifications = await listNotifications(household);
  const unread = notifications.filter(({ isRead }) => !isRead);
  const read = notifications.filter(({ isRead }) => isRead);

  return (
    <>
      <PageHeader
        title="Notifications"
        description="What needs attention now. Each one goes away by itself once it's dealt with."
        action={
          unread.length > 1 && (
            <MarkAllRead householdId={household.id} keys={unread.slice(0, 200).map(({ key }) => key)} />
          )
        }
      />
      <Shelf title="New" count={unread.length || undefined}>
        {unread.length > 0 ? (
          <NotificationList householdId={household.id} notifications={unread} />
        ) : (
          <p className="max-w-prose text-muted-foreground">
            {read.length > 0
              ? "You've seen everything."
              : "Nothing needs attention. Dates coming up, things running low, today's meals and price drops show up here."}
          </p>
        )}
      </Shelf>
      {read.length > 0 && (
        <Shelf title="Seen" count={read.length}>
          <NotificationList householdId={household.id} notifications={read} />
        </Shelf>
      )}
    </>
  );
}
