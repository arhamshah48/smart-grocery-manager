interface Regional {
  locale: string;
  timezone: string;
}

/** "Thursday, December 31", in the household's own time zone. */
export function formatDay(date: Date, { locale, timezone }: Regional): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: timezone,
  }).format(date);
}

export function formatDate(date: Date, { locale, timezone }: Regional): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: timezone }).format(date);
}

export function formatDateTime(date: Date, { locale, timezone }: Regional): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "5 hours ago" within a week, then the date. */
export function formatRelative(date: Date, now: Date, regional: Regional): string {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) >= 7 * 86_400) return formatDate(date, regional);

  const formatter = new Intl.RelativeTimeFormat(regional.locale, { numeric: "auto" });
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.trunc(seconds / size), unit);
  }
  return "Just now";
}

/** Names of the days, Sunday first, to match how the database numbers them. */
export function weekdayNames(locale: string): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  // 4 January 1970 was a Sunday.
  return Array.from({ length: 7 }, (_, day) => formatter.format(new Date(Date.UTC(1970, 0, 4 + day))));
}
