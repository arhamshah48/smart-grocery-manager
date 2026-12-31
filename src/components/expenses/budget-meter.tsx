import { compareWithBudget } from "@/lib/utilities/budget";
import { formatMoney } from "@/lib/utilities/money";

interface BudgetMeterProps {
  spent: number;
  budget: number;
  currencyCode: string;
  locale: string;
  /** Left out for months that are over. */
  daysLeft?: number;
}

/** How far along the budget is. Going over is said in words: red already means expired food. */
export function BudgetMeter({ spent, budget, currencyCode, locale, daysLeft }: BudgetMeterProps) {
  const { left, share, percent } = compareWithBudget(spent, budget);
  const money = (amount: number) => formatMoney(amount, currencyCode, locale);
  const days =
    daysLeft === undefined
      ? ""
      : daysLeft === 0
        ? " on the last day"
        : ` with ${daysLeft === 1 ? "1 day" : `${daysLeft} days`} to go`;
  const text =
    left < 0
      ? `${money(-left)} over the budget of ${money(budget)}.`
      : `${money(left)} left of ${money(budget)}${days}.`;
  return (
    <div className="grid max-w-md gap-2">
      <div
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={`${percent}% used. ${text}`}
        className="h-2.5 overflow-hidden rounded-full bg-chart-track"
      >
        <div
          className="h-full origin-left animate-grow rounded-full bg-chart"
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className="flex justify-between gap-4 text-sm">
        <span>{text}</span>
        <span className="shrink-0 text-muted-foreground figures">{percent}% used</span>
      </p>
    </div>
  );
}
