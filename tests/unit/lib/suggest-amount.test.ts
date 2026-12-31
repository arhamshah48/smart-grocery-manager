import { describe, expect, it } from "vitest";
import { multiplyQuantity } from "@/constants/units";
import { suggestAmount } from "@/lib/utilities/suggest-amount";

describe("suggestAmount", () => {
  it("keeps an amount the product can be measured in", () => {
    expect(suggestAmount({ quantity: 500, unit: "ml" }, { defaultUnit: "l" })).toEqual({
      quantity: 500,
      unit: "ml",
    });
    expect(suggestAmount({ quantity: 2, unit: "l" }, undefined)).toEqual({ quantity: 2, unit: "l" });
  });

  it("uses last time's size when all it knows is how many, and says so", () => {
    const milk = { defaultUnit: "l", lastAmount: { quantity: 0.355, unit: "l" } } as const;
    expect(suggestAmount({ quantity: 3, unit: "item" }, milk)).toEqual({
      quantity: 1.065,
      unit: "l",
      isGuess: true,
    });
  });

  it("leaves it empty when nothing says how much", () => {
    expect(suggestAmount({ quantity: 1, unit: "item" }, { defaultUnit: "kg" })).toEqual({
      quantity: "",
      unit: "kg",
    });
    const flour = { defaultUnit: "kg", lastAmount: { quantity: 2, unit: "kg" } } as const;
    expect(suggestAmount({ quantity: 1, unit: "l" }, flour)).toEqual({ quantity: "", unit: "kg" });
  });

  it("counts one when the household counts them", () => {
    expect(suggestAmount({ quantity: 400, unit: "g" }, { defaultUnit: "item" })).toEqual({
      quantity: 1,
      unit: "item",
    });
  });
});

describe("multiplyQuantity", () => {
  it("doesn't pick up the errors of decimals in JavaScript", () => {
    expect(0.1 * 3).not.toBe(0.3);
    expect(multiplyQuantity(0.1, 3)).toBe(0.3);
  });
});
