import Link from "next/link";
import { AddToListButton } from "@/components/shopping/add-to-list-button";
import { Button } from "@/components/ui/button";
import { formatQuantity } from "@/constants/units";
import type { ProductStock } from "@/services/inventory/inventory-service";

interface ProductRowProps {
  product: ProductStock;
  locale: string;
  canChange: boolean;
  lists: { id: string; name: string }[];
  /** What is on those lists already. */
  wanted: { productId: string | null; listId: string }[];
}

/** A product as a whole, for when what matters is how much there is and not which carton. */
export function ProductRow({ product, locale, canChange, lists, wanted }: ProductRowProps) {
  const { id, name, categoryName, quantity, defaultUnit, lowStockQuantity, batchCount } = product;
  const left = batchCount === 0 ? "None left" : `${formatQuantity(quantity, defaultUnit, locale)} left`;
  const listId = wanted.find(({ productId }) => productId === id)?.listId;
  const list = lists.find((candidate) => candidate.id === listId);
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
      {list ? (
        <Button asChild variant="ghost">
          <Link href={`/shopping/${list.id}`} aria-label={`${name} is on ${list.name}`}>
            On your list
          </Link>
        </Button>
      ) : (
        canChange && <AddToListButton name={name} lists={lists} />
      )}
    </li>
  );
}
