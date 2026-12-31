import { describe, expect, it } from "vitest";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import { type ReadLine, suggestLine } from "@/services/receipts/prepare-review";

const milk: KnownProduct = {
  id: "milk",
  name: "Milk",
  categoryId: "dairy",
  defaultUnit: "l",
  quantity: 1,
  locationId: "fridge",
  lastAmount: { quantity: 2, unit: "l" },
  timesAdded: 3,
};
const line: ReadLine = {
  id: "line",
  rawText: "MILK 2% 4L 6.49",
  name: "Milk 2%",
  quantity: 4,
  unit: "l",
  lineTotal: 6.49,
  isUncertain: false,
  isCharge: false,
};
const suggest = (changes: Partial<ReadLine> = {}, help: Partial<Parameters<typeof suggestLine>[1]> = {}) =>
  suggestLine(
    { ...line, ...changes },
    {
      products: [milk],
      remembered: new Map(),
      rememberedCategories: new Map(),
      addedAlready: [],
      purchasedOn: "2026-12-28",
      otherCategoryId: "other",
      ...help,
    },
  );

describe("suggestLine", () => {
  it("fills in what the household already knows", () => {
    expect(suggest()).toMatchObject({
      action: "add",
      name: "Milk",
      quantity: 4,
      unit: "l",
      locationId: "fridge",
      categoryId: "dairy",
    });
  });

  it("asks for the place of something new instead of picking one", () => {
    expect(suggest({ name: "Dish soap" })).toMatchObject({
      action: "add",
      name: "Dish soap",
      locationId: "",
      categoryId: "other",
    });
  });

  it("leaves the choice open when the line was hard to read", () => {
    expect(suggest({ isUncertain: true }).action).toBe("");
  });

  it("leaves the choice open when it may already be on the shelf", () => {
    const addedAlready = [{ productId: "milk", purchasedOn: "2026-12-28" }];
    expect(suggest({}, { addedAlready }).action).toBe("");
    expect(suggest({}, { addedAlready, purchasedOn: "2026-12-20" }).action).toBe("add");
  });

  it("only keeps the price of a deposit, without guessing a category", () => {
    const deposit = { name: "Deposit", isCharge: true };
    expect(suggest(deposit)).toMatchObject({ action: "keep", categoryId: "" });
    const rememberedCategories = new Map([["Deposit", "beverages"]]);
    expect(suggest(deposit, { rememberedCategories }).categoryId).toBe("beverages");
  });

  it("remembers what the same words meant last time", () => {
    expect(suggest({ name: "Mlk hmgnzd" }, { remembered: new Map([["Mlk hmgnzd", "milk"]]) })).toMatchObject({
      action: "add",
      name: "Milk",
    });
    expect(suggest({ name: "Milk 2%" }, { remembered: new Map([["Milk 2%", null]]) })).toMatchObject({
      action: "keep",
      name: "Milk 2%",
    });
  });

  it("goes by the name when the product it remembers is gone", () => {
    expect(suggest({}, { remembered: new Map([["Milk 2%", "deleted"]]) }).name).toBe("Milk");
  });

  it("marks an amount taken from last time as a guess", () => {
    expect(suggest({ quantity: 2, unit: "item" })).toMatchObject({ quantity: 4, unit: "l", isGuess: true });
  });
});
