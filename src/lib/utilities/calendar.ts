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

export function addDays(date: string, count: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

/** Months are written as their first day, "2026-12-01", as the database groups them. */
export const monthOf = (date: string) => `${date.slice(0, 7)}-01`;

export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, number! - 1 + count, 1)).toISOString().slice(0, 10);
}

/** "December 2026", or "Dec" where there is little room. */
export function formatMonth(month: string, locale: string, style: "full" | "short" = "full"): string {
  return new Intl.DateTimeFormat(locale, {
    month: style === "full" ? "long" : "short",
    year: style === "full" ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(Date.parse(`${month}T00:00:00Z`));
}

/** How many days of its month come after this one. */
export function daysLeftInMonth(today: string): number {
  const last = Date.parse(`${addMonths(monthOf(today), 1)}T00:00:00Z`) - DAY_MS;
  return Math.round((last - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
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

/** The first day of the week this day is in. `startsOn` counts from Sunday, which is 0. */
export function weekOf(date: string, startsOn: number): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday - startsOn + 7) % 7));
}

export const daysOfWeek = (week: string): string[] =>
  Array.from({ length: 7 }, (_, day) => addDays(week, day));

/** "Monday, January 4", or "Mon, Jan 4" where there is little room. */
export function formatWeekday(date: string, locale: string, style: "full" | "short" = "full"): string {
  const width = style === "full" ? "long" : "short";
  return new Intl.DateTimeFormat(locale, {
    weekday: width,
    month: width,
    day: "numeric",
    timeZone: "UTC",
  }).format(Date.parse(`${date}T00:00:00Z`));
}

/** "Jan 4 – 10, 2027", however the household's language writes it. */
export function formatWeek(week: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).formatRange(
    Date.parse(`${week}T00:00:00Z`),
    Date.parse(`${addDays(week, 6)}T00:00:00Z`),
  );
}
