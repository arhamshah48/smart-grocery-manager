"use client";

import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMonth } from "@/lib/utilities/calendar";
import { formatMoney } from "@/lib/utilities/money";
import type { MonthTotal } from "@/services/purchases/spending-service";

interface SpendingChartProps {
  months: MonthTotal[];
  currencyCode: string;
  locale: string;
}

const TICK = { fill: "var(--muted-foreground)", fontSize: 13 };

/** One bar a month. The same numbers are in the table below it, with a way into each month. */
export function SpendingChart({ months, currencyCode, locale }: SpendingChartProps) {
  const money = (amount: number) => formatMoney(amount, currencyCode, locale);
  const rounded = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 0,
  });
  return (
    <div className="grid gap-3">
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={months}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            title={`Spending by month, ${formatMonth(months[0]!.month, locale)} to ${formatMonth(months.at(-1)!.month, locale)}`}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              tickFormatter={(month: string) => formatMonth(month, locale, "short")}
              tick={TICK}
              tickLine={false}
              axisLine={{ stroke: "var(--input)" }}
              tickMargin={8}
              interval="preserveStartEnd"
            />
            <YAxis
              width="auto"
              tickFormatter={(amount: number) => rounded.format(amount)}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              tickCount={4}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) => {
                const total = payload[0]?.payload as MonthTotal | undefined;
                if (!active || !total) return null;
                return (
                  <div className="rounded-control border border-border bg-popover px-3 py-2 text-sm shadow-popover">
                    <p className="font-medium figures">{money(total.spent)}</p>
                    <p className="text-muted-foreground">{formatMonth(total.month, locale)}</p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="spent"
              fill="var(--chart)"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer py-1.5 text-muted-foreground hover:text-foreground">
          Show the numbers
        </summary>
        <table className="mt-2 w-full max-w-sm">
          <thead className="sr-only">
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Spent</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map(({ month, spent }) => (
              <tr key={month} className="border-b border-border">
                <th scope="row" className="text-left font-normal">
                  <Link
                    href={`/expenses?month=${month.slice(0, 7)}`}
                    className="block py-2 underline underline-offset-4"
                  >
                    {formatMonth(month, locale)}
                  </Link>
                </th>
                <td className="py-2 text-right tabular-nums">{money(spent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
