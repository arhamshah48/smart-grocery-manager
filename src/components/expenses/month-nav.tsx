import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { addMonths, formatMonth } from "@/lib/utilities/calendar";

interface MonthNavProps {
  month: string;
  currentMonth: string;
  locale: string;
}

export function MonthNav({ month, currentMonth, locale }: MonthNavProps) {
  const step = (count: number) => {
    const to = addMonths(month, count);
    return (
      <Button asChild variant="secondary">
        <Link href={`/expenses?month=${to.slice(0, 7)}`}>
          {count < 0 && <ChevronLeft aria-hidden />}
          {formatMonth(to, locale)}
          {count > 0 && <ChevronRight aria-hidden />}
        </Link>
      </Button>
    );
  };
  return (
    <nav aria-label="Months" className="flex flex-wrap items-center gap-2 pb-6">
      {step(-1)}
      {month < currentMonth && step(1)}
      {addMonths(month, 1) < currentMonth && (
        <Button asChild variant="ghost">
          <Link href="/expenses">This month</Link>
        </Button>
      )}
    </nav>
  );
}
