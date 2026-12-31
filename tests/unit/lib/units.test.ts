import { describe, expect, it } from "vitest";
import { formatQuantity, MEASUREMENT_UNITS, unitOptions } from "@/constants/units";

const values = (options: { value: string }[]) => options.map(({ value }) => value);

describe("unitOptions", () => {
  it("offers every unit, the household's own system first", () => {
    expect(values(unitOptions("metric")).slice(0, 3)).toEqual(["item", "g", "kg"]);
    expect(values(unitOptions("imperial")).slice(0, 3)).toEqual(["item", "oz", "lb"]);
    for (const system of ["metric", "imperial"] as const) {
      expect(values(unitOptions(system)).toSorted()).toEqual([...MEASUREMENT_UNITS].toSorted());
    }
  });

  it("only offers units that convert to the one in use", () => {
    expect(values(unitOptions("metric", "kg"))).toEqual(["g", "kg", "oz", "lb"]);
    expect(values(unitOptions("imperial", "l"))).toEqual(["fl_oz", "ml", "l"]);
    expect(values(unitOptions("metric", "item"))).toEqual(["item"]);
  });
});

describe("formatQuantity", () => {
  it.each([
    [0.5, "l", "en-CA", "0.5\u00a0L"],
    [1, "item", "en-CA", "1\u00a0item"],
    [0.5, "item", "en-CA", "0.5\u00a0items"],
    [1200, "g", "en-CA", "1,200\u00a0g"],
    [0.333, "kg", "en-CA", "0.333\u00a0kg"],
    [1.5, "fl_oz", "de-DE", "1,5\u00a0fl oz"],
  ] as const)("writes %s %s in %s as %s", (quantity, unit, locale, expected) => {
    expect(formatQuantity(quantity, unit, locale)).toBe(expected);
  });
});
