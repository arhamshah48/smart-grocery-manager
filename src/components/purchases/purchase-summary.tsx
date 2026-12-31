import Link from "next/link";
import { RowList } from "@/components/layout/page";
import { formatQuantity } from "@/constants/units";
import { formatMoney } from "@/lib/utilities/money";
import { PAYMENT_METHODS } from "@/lib/validation/purchases";
import type { Purchase } from "@/services/purchases/purchase-service";

/** Everything a purchase says, for its own page and for the receipt it came from. */
export function PurchaseSummary({ purchase, locale }: { purchase: Purchase; locale: string }) {
  const money = (amount: number) => formatMoney(amount, purchase.currencyCode, locale);
  const sums = [
    ...(purchase.discountTotal > 0 ? [{ label: "Money off", amount: -purchase.discountTotal }] : []),
    ...purchase.taxes,
  ];
  return (
    <div className="grid gap-4">
      {purchase.items.length > 0 && (
        <RowList>
          {purchase.items.map(({ id, description, productId, categoryName, quantity, unit, lineTotal }) => (
            <li key={id} className="flex items-baseline justify-between gap-6 px-4 py-3">
              <div className="min-w-0 break-words">
                {productId ? (
                  <Link href={`/inventory/${productId}`} className="font-medium hover:underline">
                    {description}
                  </Link>
                ) : (
                  <span className="font-medium">{description}</span>
                )}
                <p className="text-sm text-muted-foreground figures">
                  {[
                    quantity && unit && formatQuantity(quantity, unit, locale),
                    categoryName ?? "No category",
                    // Lines written down by hand never were.
                    purchase.source !== "manual" && !productId && "Not in the inventory",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <p className="shrink-0 figures">{lineTotal === null ? "No price" : money(lineTotal)}</p>
            </li>
          ))}
        </RowList>
      )}
      <dl className="grid gap-1 px-4">
        {sums.map(({ label, amount }, index) => (
          <div key={index} className="flex justify-between gap-6 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="figures">{money(amount)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-6 font-medium">
          <dt>Total</dt>
          <dd className="figures">{money(purchase.total)}</dd>
        </div>
        {purchase.paymentMethod && (
          <div className="flex justify-between gap-6 text-sm">
            <dt className="text-muted-foreground">Paid with</dt>
            <dd>{PAYMENT_METHODS[purchase.paymentMethod]}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
