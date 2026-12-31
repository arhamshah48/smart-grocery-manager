import { describe, expect, it } from "vitest";
import { canSeeMoney } from "@/lib/permissions/roles";
import { compareWithBudget } from "@/lib/utilities/budget";
import { addDays, addMonths, daysLeftInMonth, monthOf } from "@/lib/utilities/calendar";
import { monthSchema } from "@/lib/validation/purchases";
import { fillMonths } from "@/services/purchases/spending-service";

describe("compareWithBudget", () => {
  it("counts in cents", () => {
    expect(compareWithBudget(0.1 + 0.2, 0.3)).toEqual({ left: 0, share: 1, percent: 100 });
    expect(compareWithBudget(241.52, 300)).toMatchObject({ left: 58.48, percent: 80 });
  });

  it("never says all is used while something is left", () => {
    expect(compareWithBudget(299.99, 300).percent).toBe(99);
  });

  it("goes past the budget, though the meter can't", () => {
    expect(compareWithBudget(450, 300)).toEqual({ left: -150, share: 1, percent: 150 });
  });
});

describe("fillMonths", () => {
  it("counts a month without purchases as zero", () => {
    const totals = [
      { month: "2026-11-01", spent: 5 },
      { month: "2027-01-01", spent: 7 },
    ];
    expect(fillMonths(totals, "2027-02-01").map(({ spent }) => spent)).toEqual([5, 0, 7, 0]);
    expect(fillMonths([], "2027-02-01")).toEqual([]);
  });
});

describe("months", () => {
  it("cross the year, and know their length", () => {
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
    expect(monthOf("2026-12-31")).toBe("2026-12-01");
    expect(daysLeftInMonth("2028-02-01")).toBe(28);
    expect(daysLeftInMonth("2026-12-31")).toBe(0);
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("are only read from an address when they make sense", () => {
    expect(monthSchema.parse("2026-11")).toBe("2026-11-01");
    for (const wrong of ["2026-13", "november", "2026-11-05", undefined, ["2026-11", "2026-12"]]) {
      expect(monthSchema.parse(wrong)).toBeUndefined();
    }
  });
});

describe("canSeeMoney", () => {
  it("includes everyone from the chosen role up", () => {
    const see = (role: "viewer" | "member" | "administrator" | "owner") =>
      canSeeMoney({ role, moneyMinRole: "administrator" });
    expect([see("viewer"), see("member"), see("administrator"), see("owner")]).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });
});
