import { Check, CircleHelp, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { RowList } from "@/components/layout/page";
import { type Amount, formatAmount } from "@/lib/recipes/amounts";
import type { MatchedIngredient } from "@/lib/recipes/match";

export function IngredientList({
  ingredients,
  locale,
}: {
  ingredients: MatchedIngredient[];
  locale: string;
}) {
  return (
    <RowList>
      {ingredients.map((ingredient, index) => (
        <Ingredient key={index} ingredient={ingredient} locale={locale} />
      ))}
    </RowList>
  );
}

const ICONS = {
  have: Check,
  staple: Check,
  check: CircleHelp,
  short: ShoppingBasket,
  missing: ShoppingBasket,
};

function Ingredient({ ingredient, locale }: { ingredient: MatchedIngredient; locale: string }) {
  const { name, preparation, isOptional, availability, stock, swap } = ingredient;
  const Icon = ICONS[availability];
  const isLacking = availability === "missing" || availability === "short";
  const amount = describeAmount(ingredient, locale);
  return (
    <li className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]">
      <p>
        {amount && <span className="figures">{amount} </span>}
        <span className="font-medium">{stock[0] ? <ProductLink ingredient={ingredient} /> : name}</span>
        <span className="text-muted-foreground">
          {preparation && `, ${preparation}`}
          {!amount && ", to taste"}
          {isOptional && " (optional)"}
        </span>
      </p>
      <div className="grid gap-0.5 text-sm text-muted-foreground">
        <p className={isLacking && !isOptional ? "flex gap-2 font-medium text-foreground" : "flex gap-2"}>
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {describeStock(ingredient, locale)}
        </p>
        {swap && (
          <p className="pl-6">
            You have {swap.name}. {swap.note}
          </p>
        )}
      </div>
    </li>
  );
}

/** The kitchen's own name for it, when that says more: "yogurt" is the Greek yogurt. */
function ProductLink({ ingredient: { name, stock } }: { ingredient: MatchedIngredient }) {
  return (
    <Link
      href={`/inventory/${stock[0]!.productId}`}
      className="underline decoration-foreground/25 underline-offset-4"
    >
      {name}
    </Link>
  );
}

function describeAmount(
  { quantity, unit, otherQuantity, otherUnit }: MatchedIngredient,
  locale: string,
): string | undefined {
  if (quantity === null || !unit) return undefined;
  const first = formatAmount({ quantity, unit }, locale);
  if (otherQuantity === null || !otherUnit) return first;
  const other = { quantity: otherQuantity, unit: otherUnit };
  return `${first} (${otherUnit === "item" ? "about " : ""}${formatAmount(other, locale)})`;
}

function describeStock({ name, availability, stock, missing }: MatchedIngredient, locale: string): string {
  const inKitchen = () => {
    const names = [...new Set(stock.map((item) => item.name))].join(" and ");
    const amounts = stock.map((item) => withItems(item, locale)).join(" and ");
    return names.toLowerCase() === name.toLowerCase() ? amounts : `${amounts} of ${lowerFirst(names)}`;
  };
  switch (availability) {
    case "have":
      return `You have ${inKitchen()}`;
    case "staple":
      return "Always in the kitchen";
    case "check":
      return `You have ${inKitchen()}. Is that enough?`;
    case "short":
      return `You have ${inKitchen()}. ${missing ? `${withItems(missing, locale)} more needed.` : ""}`;
    case "missing":
      return "You don't have this";
  }
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const withItems = (amount: Amount, locale: string) =>
  amount.unit === "item"
    ? `${formatAmount(amount, locale)} ${amount.quantity === 1 ? "item" : "items"}`
    : formatAmount(amount, locale);
