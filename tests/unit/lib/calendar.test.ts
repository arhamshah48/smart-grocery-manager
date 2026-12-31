import { describe, expect, it } from "vitest";
import { describeDaysLeft, describePackageDate, formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { formatMoney } from "@/lib/utilities/money";

describe("todayIn", () => {
  it("is the day where the household lives", () => {
    const now = new Date("2027-01-01T04:30:00Z");
    expect(todayIn("America/Toronto", now)).toBe("2026-12-31");
    expect(todayIn("America/St_Johns", now)).toBe("2027-01-01");
  });

  it("copes with the days the clocks change", () => {
    expect(todayIn("America/Toronto", new Date("2027-03-14T06:59:00Z"))).toBe("2027-03-14");
    expect(todayIn("America/Toronto", new Date("2027-11-08T04:59:00Z"))).toBe("2027-11-07");
  });
});

describe("formatCalendarDate", () => {
  const options = { locale: "en-CA", today: "2026-12-31" };

  it("leaves out the year when the date is close, even in the next one", () => {
    expect(formatCalendarDate("2027-01-03", options)).toBe("Jan 3");
    expect(formatCalendarDate("2026-12-01", options)).toBe("Dec 1");
  });

  it("gives the year when it could be mistaken for a closer date", () => {
    expect(formatCalendarDate("2027-12-30", options)).toBe("Dec 30, 2027");
    expect(formatCalendarDate("2026-01-03", options)).toBe("Jan 3, 2026");
  });
});

describe("describeDaysLeft", () => {
  it.each([
    [0, "Today"],
    [1, "Tomorrow"],
    [-1, "Yesterday"],
    [9, "9 days"],
    [14, "2 weeks"],
    [59, "8 weeks"],
    [60, "1 month"],
    [70, "2 months"],
    [365, "11 months"],
    [731, "2 years"],
    [-2, "2 days ago"],
    [-800, "2 years ago"],
  ])("describes %i days as %s", (days, expected) => {
    expect(describeDaysLeft(days)).toBe(expected);
  });
});

describe("describePackageDate", () => {
  const options = { locale: "en-CA", today: "2026-12-31" };

  it("never says that something past its best-before date has expired", () => {
    const past = { date: "2026-12-30", daysLeft: -1 };
    expect(describePackageDate({ dateType: "best_before", ...past }, options)).toBe("Best before Dec 30");
    expect(describePackageDate({ dateType: "expiry", ...past }, options)).toBe("Expired Dec 30");
  });

  it("says when a date is still ahead, or missing", () => {
    const today = { date: "2026-12-31", daysLeft: 0 };
    expect(describePackageDate({ dateType: "expiry", ...today }, options)).toBe("Expires Dec 31");
    expect(describePackageDate({ dateType: "none", date: null, daysLeft: null }, options)).toBe("No date");
  });
});

describe("formatMoney", () => {
  it("uses the currency the price was paid in", () => {
    expect(formatMoney(4.5, "CAD", "en-CA")).toBe("$4.50");
    expect(formatMoney(4.5, "USD", "en-CA")).toBe("US$4.50");
  });
});
