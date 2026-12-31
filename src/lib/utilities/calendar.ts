import type { Database } from "@/types/database";

/** Days without a time, such as the date on a carton, written "2027-01-31" as Postgres does. */

type DateType = Database["public"]["Enums"]["batch_date_type"];

/** What day it is now where the household lives, which may differ from this device. */
export function todayIn(timezone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

const DAY_MS = 86_400_000;

/** "Jan 31", with the year once it is more than half a year away. */
export function formatCalendarDate(date: string, { locale, today }: { locale: string; today: string }) {
  const day = Date.parse(`${date}T00:00:00Z`);
  const distance = Math.abs(day - Date.parse(`${today}T00:00:00Z`)) / DAY_MS;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: distance > 180 ? "numeric" : undefined,
    // Read and written as UTC, so no time zone can shift it to the day before.
    timeZone: "UTC",
  }).format(day);
}

/** Short enough for a label: "Tomorrow", "9 days", "3 months", "2 days ago". */
export function describeDaysLeft(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  const size = Math.abs(days);
  const [count, unit] =
    size < 14
      ? [size, "day"]
      : size < 60
        ? [Math.floor(size / 7), "week"]
        : size < 731
          ? [Math.floor(size / 30.44), "month"]
          : [Math.floor(size / 365.25), "year"];
  const amount = `${count} ${unit}${count === 1 ? "" : "s"}`;
  return days < 0 ? `${amount} ago` : amount;
}

/**
 * Says which kind of date it is, because they mean different things. Past dates are stated as
 * facts: nothing here says whether the food is still good.
 */
export function describePackageDate(
  { dateType, date, daysLeft }: { dateType: DateType; date: string | null; daysLeft: number | null },
  options: { locale: string; today: string },
): string {
  if (dateType === "none" || !date) return "No date";
  const day = formatCalendarDate(date, options);
  if (dateType === "best_before") return `Best before ${day}`;
  return `${(daysLeft ?? 0) < 0 ? "Expired" : "Expires"} ${day}`;
}
