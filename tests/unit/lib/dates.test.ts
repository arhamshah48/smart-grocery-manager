import { describe, expect, it } from "vitest";
import { formatDate, formatDay, formatRelative, weekdayNames } from "@/lib/utilities/dates";

const toronto = { locale: "en-CA", timezone: "America/Toronto" };
const vancouver = { locale: "en-CA", timezone: "America/Vancouver" };

describe("dates in the household's time zone", () => {
  it("shows the day where the household is, not where the server is", () => {
    const justAfterMidnightInToronto = new Date("2026-07-02T04:30:00Z");
    expect(formatDay(justAfterMidnightInToronto, toronto)).toBe("Thursday, July 2");
    expect(formatDay(justAfterMidnightInToronto, vancouver)).toBe("Wednesday, July 1");
  });
});

describe("formatRelative", () => {
  const now = new Date("2026-07-10T12:00:00Z");
  it.each([
    ["2026-07-10T11:59:40Z", "Just now"],
    ["2026-07-10T11:55:00Z", "5 minutes ago"],
    ["2026-07-10T09:00:00Z", "3 hours ago"],
    ["2026-07-09T11:00:00Z", "yesterday"],
    ["2026-07-05T12:00:00Z", "5 days ago"],
  ])("describes %s as %s", (date, expected) => {
    expect(formatRelative(new Date(date), now, toronto)).toBe(expected);
  });

  it("switches to the date after a week", () => {
    const date = new Date("2026-06-20T12:00:00Z");
    expect(formatRelative(date, now, toronto)).toBe(formatDate(date, toronto));
  });
});

describe("weekdayNames", () => {
  it("starts on Sunday, as the database numbers them", () => {
    expect(weekdayNames("en-CA")).toEqual([
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ]);
  });
});
