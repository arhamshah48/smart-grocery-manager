import { Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatQuantity } from "@/constants/units";
import type { ProductStock } from "@/services/inventory/inventory-service";

interface ProductRowProps {
  product: ProductStock;
  locale: string;
  canChange: boolean;
}

/** A product as a whole, for when what matters is how much there is and not which carton. */
export function ProductRow({ product, locale, canChange }: ProductRowProps) {
  const { id, name, categoryName, quantity, defaultUnit, lowStockQuantity, batchCount } = product;
  const left = batchCount === 0 ? "None left" : `${formatQuantity(quantity, defaultUnit, locale)} left`;
  return (
    <li className="flex items-center gap-3 py-1.5 pr-2 pl-4">
      <div className="grid min-w-0 flex-1 py-1">
        <Link
          href={`/inventory/${id}`}
          className="justify-self-start font-medium break-words hover:underline hover:underline-offset-4"
        >
          {name}
        </Link>
        <span className="text-sm text-muted-foreground">
          {lowStockQuantity === null
            ? categoryName
            : `${left}. Low below ${formatQuantity(lowStockQuantity, defaultUnit, locale)}.`}
        </span>
      </div>
      {canChange && (
        <Button asChild variant="secondary">
          <Link href={`/inventory/new?product=${id}`} aria-label={`Add more ${name}`}>
            <Plus aria-hidden />
            Add
          </Link>
        </Button>
      )}
    </li>
  );
}
