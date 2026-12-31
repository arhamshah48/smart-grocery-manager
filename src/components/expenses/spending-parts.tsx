import { RowList } from "@/components/layout/page";
import { formatMoney } from "@/lib/utilities/money";
import type { SpendingPart } from "@/services/purchases/spending-service";

const OTHER_PARTS = {
  unsorted: "Not sorted into a category",
  tax: "Tax",
  discount: "Money off",
};

/** Bars for the categories, and plain rows for what isn't one. Together they make the total. */
export function SpendingParts({
  parts,
  currencyCode,
  locale,
}: {
  parts: SpendingPart[];
  currencyCode: string;
  locale: string;
}) {
  const money = (amount: number) => formatMoney(amount, currencyCode, locale);
  const categories = parts.filter(({ kind }) => kind === "category");
  const others = parts.flatMap(({ kind, amount }) =>
    kind === "category" || amount === 0 ? [] : [{ kind, amount }],
  );
  const most = Math.max(...categories.map(({ amount }) => amount), 0);
  return (
    <RowList>
      {categories.map(({ name, amount }) => (
        <li key={name} className="grid gap-1.5 px-4 py-3">
          <div className="flex items-baseline justify-between gap-6">
            <span className="min-w-0 break-words">{name}</span>
            <span className="shrink-0 figures">{money(amount)}</span>
          </div>
          {amount > 0 && (
            <div
              aria-hidden
              className="h-2 min-w-0.5 origin-left animate-grow rounded-r-[4px] bg-chart"
              style={{ width: `${(amount / most) * 100}%` }}
            />
          )}
        </li>
      ))}
      {others.map(({ kind, amount }) => (
        <li key={kind} className="flex items-baseline justify-between gap-6 px-4 py-3 text-muted-foreground">
          <span>{OTHER_PARTS[kind]}</span>
          <span className="shrink-0 figures">{money(amount)}</span>
        </li>
      ))}
    </RowList>
  );
}
