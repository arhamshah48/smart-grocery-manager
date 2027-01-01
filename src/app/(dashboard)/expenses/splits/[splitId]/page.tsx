import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { CopySplit } from "@/components/splits/copy-split";
import { DeleteSplit } from "@/components/splits/delete-split";
import { formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { formatMoney } from "@/lib/utilities/money";
import { idSchema } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { canDeleteSplit, findSplit } from "@/services/splits/split-service";

export const metadata: Metadata = { title: "Split bill" };

export default async function SplitPage({ params }: PageProps<"/expenses/splits/[splitId]">) {
  const splitId = idSchema.safeParse((await params).splitId);
  if (!splitId.success) notFound();
  const [user, household] = await Promise.all([requireUser(), requireHousehold()]);
  // The database hides it from people who can't see money and don't share it.
  const split = await findSplit(household.id, splitId.data);
  if (!split) notFound();

  const { locale } = household;
  const money = (amount: number) => formatMoney(amount, split.currencyCode, locale);
  const day = formatCalendarDate(split.billedOn, { locale, today: todayIn(household.timezone) });
  const title = split.storeName ?? "Bill";
  const shares = split.shares.map((share, index) => ({
    ...share,
    key: share.userId ?? index,
    name: share.name ?? "Someone who left",
  }));
  const isUneven = new Set(shares.map(({ amount }) => amount)).size > 1;
  const summary = [
    `${title}, ${day}: ${money(split.total)} between ${shares.length} people`,
    ...shares.map(({ name, amount }) => `${name}: ${money(amount)}`),
  ].join("\n");

  return (
    <>
      <PageHeader title={title} description={`${money(split.total)}, ${day}`} />
      <Shelf title="Each person's share">
        <div className="grid max-w-md grid-cols-1 gap-4">
          <RowList>
            {shares.map(({ key, userId, name, amount }) => (
              <li key={key} className="flex items-baseline justify-between gap-6 px-4 py-3">
                <span className="min-w-0 break-words">
                  {name}
                  {userId === user.id && " (you)"}
                </span>
                <span className="shrink-0 font-medium figures">{money(amount)}</span>
              </li>
            ))}
          </RowList>
          {isUneven && (
            <p className="text-sm text-muted-foreground">
              The total can&apos;t be divided exactly, so some shares are a cent more.
            </p>
          )}
          <CopySplit summary={summary} />
        </div>
      </Shelf>
      {canDeleteSplit(split, { userId: user.id, role: household.role }) && (
        <Shelf title="Delete" description="Nobody in your household will see this split any more.">
          <DeleteSplit splitId={split.id} />
        </Shelf>
      )}
    </>
  );
}
