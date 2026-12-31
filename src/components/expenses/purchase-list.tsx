import Link from "next/link";
import { RowList } from "@/components/layout/page";
import { formatCalendarDate } from "@/lib/utilities/calendar";
import { formatMoney } from "@/lib/utilities/money";
import type { PurchaseEntry } from "@/services/purchases/purchase-service";

interface PurchaseListProps {
  purchases: PurchaseEntry[];
  locale: string;
  today: string;
}

export function PurchaseList({ purchases, locale, today }: PurchaseListProps) {
  return (
    <RowList>
      {purchases.map(({ id, storeName, purchasedOn, total, currencyCode, itemCount }) => (
        <li key={id} className="relative flex justify-between gap-6 px-4 py-3 hover:bg-muted/50">
          <div className="min-w-0">
            {/* The whole row can be tapped, but only the name is read out as the link. */}
            <Link href={`/expenses/${id}`} className="font-medium break-words after:absolute after:inset-0">
              {storeName ?? "Purchase"}, {formatCalendarDate(purchasedOn, { locale, today })}
            </Link>
            <p className="text-sm text-muted-foreground">
              {itemCount === 0 ? "Only the total" : itemCount === 1 ? "1 line" : `${itemCount} lines`}
            </p>
          </div>
          <p className="shrink-0 figures">{formatMoney(total, currencyCode, locale)}</p>
        </li>
      ))}
    </RowList>
  );
}
