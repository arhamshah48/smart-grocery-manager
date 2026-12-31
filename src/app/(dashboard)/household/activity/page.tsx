import type { Metadata } from "next";
import Link from "next/link";
import { ActivityList } from "@/components/household/activity-list";
import { PageHeader } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { listActivity } from "@/services/activity/activity-service";
import { requireHousehold } from "@/services/households/household-service";

export const metadata: Metadata = { title: "Activity" };

const PAGE_SIZE = 30;
const MAX_PAGE = 1000;

export default async function ActivityPage({ searchParams }: PageProps<"/household/activity">) {
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested >= 1 && requested <= MAX_PAGE ? requested : 1;
  const household = await requireHousehold();
  const { entries, hasMore } = await listActivity(household.id, { limit: PAGE_SIZE, page });

  return (
    <>
      <PageHeader title="Activity" description={`What has changed in ${household.name}`} />
      {entries.length > 0 ? (
        <ActivityList entries={entries} regional={household} />
      ) : (
        <p className="text-muted-foreground">There is nothing this far back.</p>
      )}
      <nav aria-label="Activity pages" className="mt-6 flex gap-2">
        {page > 1 && (
          <Button asChild variant="secondary">
            <Link href={`/household/activity?page=${page - 1}`}>Newer</Link>
          </Button>
        )}
        {hasMore && (
          <Button asChild variant="secondary">
            <Link href={`/household/activity?page=${page + 1}`}>Older</Link>
          </Button>
        )}
      </nav>
    </>
  );
}
