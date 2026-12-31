import type { Metadata } from "next";
import Link from "next/link";
import { AddGroceriesHeader } from "@/components/inventory/add-groceries-header";
import { RowList, Shelf } from "@/components/layout/page";
import { MoneyHidden } from "@/components/household/money-hidden";
import { UploadReceipt } from "@/components/receipts/upload-receipt";
import { canChangeGroceries, canSeeMoney, whoSeesMoney } from "@/lib/permissions/roles";
import { formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { formatDateTime, formatRelative } from "@/lib/utilities/dates";
import { formatMoney } from "@/lib/utilities/money";
import { requireHousehold } from "@/services/households/household-service";
import { listReceipts, type ReceiptStatus } from "@/services/receipts/receipt-service";

export const metadata: Metadata = { title: "Receipts" };

const LIMIT = 50;

const STATUSES: Record<ReceiptStatus, string> = {
  uploaded: "Waiting to be read",
  processing: "Being read",
  review_required: "Ready for you to check",
  completed: "Saved",
  failed: "Couldn't be read",
};

export default async function ReceiptsPage() {
  const household = await requireHousehold();
  const header = (
    <AddGroceriesHeader household={household} description="Everything you bought, from one photo." />
  );
  if (!canChangeGroceries(household.role)) return header;
  if (!canSeeMoney(household)) return <MoneyHidden title="Receipts" household={household} />;

  const receipts = await listReceipts(household.id, LIMIT);
  const { locale, timezone } = household;
  const now = new Date();
  const today = todayIn(timezone, now);
  return (
    <>
      {header}
      <Shelf title="New receipt">
        <UploadReceipt />
      </Shelf>
      <Shelf title="Receipts" count={receipts.length || undefined} description={whoSeesMoney(household)}>
        {receipts.length === 0 ? (
          <p className="text-muted-foreground">
            Receipts you add show up here, so you can check them now or later.
          </p>
        ) : (
          <>
            <RowList>
              {receipts.map((receipt) => (
                <li
                  key={receipt.id}
                  className="relative flex justify-between gap-6 px-4 py-3 hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    {/* The whole row can be tapped, but only the name is read out as the link. */}
                    <Link
                      href={`/inventory/receipts/${receipt.id}`}
                      className="font-medium break-words after:absolute after:inset-0"
                    >
                      {receipt.storeName ?? "Receipt"}
                      {receipt.purchasedOn &&
                        `, ${formatCalendarDate(receipt.purchasedOn, { locale, today })}`}
                    </Link>
                    <p className="text-sm text-muted-foreground">{STATUSES[receipt.status]}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    {receipt.total !== null && (
                      <p className="figures">{formatMoney(receipt.total, household.currencyCode, locale)}</p>
                    )}
                    <time
                      dateTime={receipt.createdAt}
                      title={formatDateTime(new Date(receipt.createdAt), { locale, timezone })}
                      className="text-sm text-muted-foreground figures"
                    >
                      {formatRelative(new Date(receipt.createdAt), now, { locale, timezone })}
                    </time>
                  </div>
                </li>
              ))}
            </RowList>
            {receipts.length === LIMIT && (
              <p className="mt-3 text-sm text-muted-foreground">These are the {LIMIT} most recent ones.</p>
            )}
          </>
        )}
      </Shelf>
    </>
  );
}
