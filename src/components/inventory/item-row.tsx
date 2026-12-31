import Link from "next/link";
import { formatQuantity } from "@/constants/units";
import { describePackageDate } from "@/lib/utilities/calendar";
import type { InventoryItem } from "@/services/inventory/inventory-service";
import { BatchActions } from "./batch-actions";
import { DateLabel } from "./date-label";

interface ItemRowProps {
  item: InventoryItem;
  locale: string;
  today: string;
  /** On a product's own page the place says more than its name does. */
  title?: "product" | "place";
  /** For lists that aren't already grouped by place. */
  showPlace?: boolean;
}

export function ItemRow({ item, locale, today, title = "product", showPlace }: ItemRowProps) {
  const details = [
    item.dateType !== "none" &&
      describePackageDate(
        { dateType: item.dateType, date: item.useByDate, daysLeft: item.daysLeft },
        { locale, today },
      ),
    item.brand,
    showPlace && item.locationName,
  ].filter(Boolean);

  return (
    <li className="group/row flex items-stretch">
      <DateLabel
        freshness={item.freshness}
        daysLeft={item.daysLeft}
        className="group-first/row:rounded-tl-[calc(var(--radius-container)-1px)] group-last/row:rounded-bl-[calc(var(--radius-container)-1px)]"
      />
      <div className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-1.5 pl-3 sm:gap-3 sm:pl-4">
        <div className="grid min-w-0 flex-1 py-1">
          {title === "product" ? (
            <Link
              href={`/inventory/${item.productId}`}
              className="justify-self-start font-medium break-words hover:underline hover:underline-offset-4"
            >
              {item.productName}
            </Link>
          ) : (
            <span className="font-medium break-words">{item.locationName}</span>
          )}
          {(details.length > 0 || item.notes) && (
            <span className="text-sm break-words text-muted-foreground">
              {details.join(", ")}
              {item.notes && <span className="block">{item.notes}</span>}
            </span>
          )}
        </div>
        <span className="shrink-0 pr-1.5 figures">{formatQuantity(item.quantity, item.unit, locale)}</span>
        <BatchActions item={item} />
      </div>
    </li>
  );
}
