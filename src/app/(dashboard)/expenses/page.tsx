import type { Metadata } from "next";
import Link from "next/link";
import { BudgetDialog } from "@/components/expenses/budget-dialog";
import { BudgetMeter } from "@/components/expenses/budget-meter";
import { MonthNav } from "@/components/expenses/month-nav";
import { PurchaseList } from "@/components/expenses/purchase-list";
import { SpendingChart } from "@/components/expenses/spending-chart";
import { SpendingParts } from "@/components/expenses/spending-parts";
import { MoneyHidden } from "@/components/household/money-hidden";
import { PageHeader, RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { canChangeGroceries, canManageHousehold, canSeeMoney } from "@/lib/permissions/roles";
import { daysLeftInMonth, formatMonth, monthOf, todayIn } from "@/lib/utilities/calendar";
import { formatMoney } from "@/lib/utilities/money";
import { monthSchema } from "@/lib/validation/purchases";
import { requireHousehold } from "@/services/households/household-service";
import { listPurchases } from "@/services/purchases/purchase-service";
import { getMonthSpending, hasOtherCurrencies, listMonthTotals } from "@/services/purchases/spending-service";

export const metadata: Metadata = { title: "Expenses" };

const LIMIT = 100;
const MONTHS = 12;

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const requested = monthSchema.parse((await searchParams).month);
  const household = await requireHousehold();
  if (!canSeeMoney(household)) {
    return (
      <MoneyHidden title="Expenses" household={household}>
        <Shelf title="Split bills">
          <p className="max-w-prose text-muted-foreground">
            You can still see{" "}
            <Link href="/expenses/splits" className="text-primary underline underline-offset-4">
              the bills that are split with you
            </Link>
            .
          </p>
        </Shelf>
      </MoneyHidden>
    );
  }

  const { locale, currencyCode } = household;
  const today = todayIn(household.timezone);
  const currentMonth = monthOf(today);
  const month = requested && requested < currentMonth ? requested : currentMonth;
  const isCurrent = month === currentMonth;
  const [spending, months, purchases, hasMoreCurrencies] = await Promise.all([
    getMonthSpending(household, month),
    listMonthTotals(household, { until: currentMonth, count: MONTHS }),
    listPurchases(household.id, { month, limit: LIMIT }),
    hasOtherCurrencies(household, month),
  ]);
  const { spent, purchaseCount, budget, parts, stores } = spending;
  const monthName = formatMonth(month, locale);
  const money = (amount: number) => formatMoney(amount, currencyCode, locale);
  const canChange = canChangeGroceries(household.role);

  return (
    <>
      <PageHeader
        title={monthName}
        description="What your household spent on groceries"
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link href="/expenses/splits">Split bills</Link>
            </Button>
            {canChange && (
              <Button asChild>
                <Link href="/expenses/new">Record a purchase</Link>
              </Button>
            )}
          </div>
        }
      />
      <MonthNav month={month} currentMonth={currentMonth} locale={locale} />
      <Shelf
        title="Spent"
        action={
          isCurrent &&
          canManageHousehold(household.role) && (
            <BudgetDialog householdId={household.id} budget={budget} currencyCode={currencyCode} />
          )
        }
      >
        <div className="grid gap-4">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-2xl font-semibold figures">{money(spent)}</span>
            <span className="text-muted-foreground">
              {purchaseCount === 0
                ? "No purchases"
                : purchaseCount === 1
                  ? "in 1 purchase"
                  : `in ${purchaseCount} purchases`}
            </span>
          </p>
          {budget !== null ? (
            <BudgetMeter
              spent={spent}
              budget={budget}
              currencyCode={currencyCode}
              locale={locale}
              daysLeft={isCurrent ? daysLeftInMonth(today) : undefined}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {isCurrent ? "There is no budget yet." : "There was no budget this month."}
            </p>
          )}
          {hasMoreCurrencies && (
            <p className="max-w-prose text-sm">
              Some purchases this month were in another currency. They&apos;re in the list below, but
              can&apos;t be added to this.
            </p>
          )}
        </div>
      </Shelf>
      {parts.length > 0 && (
        <Shelf title="Where it went">
          <SpendingParts parts={parts} currencyCode={currencyCode} locale={locale} />
        </Shelf>
      )}
      {stores.length > 0 && (
        <Shelf title="Stores">
          <RowList>
            {stores.map(({ name, amount, purchaseCount: visits }) => (
              <li key={name} className="flex items-baseline justify-between gap-6 px-4 py-3">
                <span className="min-w-0 break-words">
                  {name ?? "No store given"}
                  <span className="ml-2 text-sm text-muted-foreground">
                    {visits === 1 ? "1 purchase" : `${visits} purchases`}
                  </span>
                </span>
                <span className="shrink-0 figures">{money(amount)}</span>
              </li>
            ))}
          </RowList>
        </Shelf>
      )}
      <Shelf title="Purchases" count={purchases.length || undefined}>
        {purchases.length > 0 ? (
          <PurchaseList purchases={purchases} locale={locale} today={today} />
        ) : (
          <p className="max-w-prose text-muted-foreground">
            {!isCurrent
              ? `Nothing was recorded for ${monthName}.`
              : canChange
                ? "Nothing recorded this month. Save a receipt, put a shopping list away with its total, or record a purchase yourself."
                : "Nothing recorded this month."}
          </p>
        )}
        {purchases.length === LIMIT && (
          <p className="mt-3 text-sm text-muted-foreground">These are the {LIMIT} latest ones.</p>
        )}
      </Shelf>
      {months.length > 1 && (
        <Shelf title="Month by month">
          <SpendingChart months={months} currencyCode={currencyCode} locale={locale} />
        </Shelf>
      )}
    </>
  );
}
