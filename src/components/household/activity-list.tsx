import { RowList } from "@/components/layout/page";
import { formatDateTime, formatRelative } from "@/lib/utilities/dates";
import type { ActivityEntry } from "@/services/activity/activity-service";

interface ActivityListProps {
  entries: ActivityEntry[];
  regional: { locale: string; timezone: string };
}

export function ActivityList({ entries, regional }: ActivityListProps) {
  const now = new Date();
  return (
    <RowList>
      {entries.map(({ id, actorName, summary, createdAt }) => {
        const date = new Date(createdAt);
        return (
          <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-4 py-3">
            <p className="min-w-0 break-words">
              <span className="font-medium">{actorName}</span> {summary}
            </p>
            <time
              dateTime={createdAt}
              title={formatDateTime(date, regional)}
              className="shrink-0 text-sm text-muted-foreground figures"
            >
              {formatRelative(date, now, regional)}
            </time>
          </li>
        );
      })}
    </RowList>
  );
}
