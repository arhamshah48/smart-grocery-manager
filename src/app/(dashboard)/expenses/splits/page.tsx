import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
import { formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { formatMoney } from "@/lib/utilities/money";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { listSplits } from "@/services/splits/split-service";

export const metadata: Metadata = { title: "Split bills" };

const LIMIT = 50;

export default async function SplitsPage() {
  const [user, household] = await Promise.all([requireUser(), requireHousehold()]);
  const splits = await listSplits(household.id, LIMIT);
  const { locale } = household;
  const today = todayIn(household.timezone);
  const canSplit = canChangeGroceries(household.role) && canSeeMoney(household);
  return (
    <>
      <PageHeader
        title="Split bills"
        description="Share a bill equally with people in your household."
        action={
          canSplit && (
            <Button asChild>
              <Link href="/expenses/splits/new">Split a bill</Link>
            </Button>
          )
        }
      />
      <Shelf title="Bills" count={splits.length || undefined}>
        {splits.length === 0 ? (
          <p className="max-w-prose text-muted-foreground">
            {canSplit
              ? "Nothing split yet. Add a photo of a bill and choose who shares it."
              : "Bills that someone splits with you show up here."}
          </p>
        ) : (
          <RowList>
            {splits.map(({ id, storeName, billedOn, total, currencyCode, shares }) => {
              const mine = shares.find(({ userId }) => userId === user.id);
              return (
                <li key={id} className="relative flex justify-between gap-6 px-4 py-3 hover:bg-muted/50">
                  <div className="min-w-0">
                    {/* The whole row can be tapped, but only the name is read out as the link. */}
                    <Link
                      href={`/expenses/splits/${id}`}
                      className="font-medium break-words after:absolute after:inset-0"
                    >
                      {storeName ?? "Bill"}, {formatCalendarDate(billedOn, { locale, today })}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {formatMoney(total, currencyCode, locale)} between {shares.length} people
                    </p>
                  </div>
                  <p className="shrink-0 text-right">
                    {mine ? (
                      <>
                        <span className="text-sm text-muted-foreground">Your share </span>
                        <span className="figures">{formatMoney(mine.amount, currencyCode, locale)}</span>
                      </>
                    ) : (
                      <span className="text-sm text-muted-foreground">Not shared with you</span>
                    )}
                  </p>
                </li>
              );
            })}
          </RowList>
        )}
        {splits.length === LIMIT && (
          <p className="mt-3 text-sm text-muted-foreground">These are the {LIMIT} latest ones.</p>
        )}
      </Shelf>
    </>
  );
}
