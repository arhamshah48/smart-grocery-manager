import { describe, expect, it } from "vitest";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import { suggestPutAwayLine } from "@/services/shopping/prepare-put-away";
import { pickSuggestions, type ShoppingItem } from "@/services/shopping/shopping-service";

const bought = (name: string, tripId: string, timesBought = 1) => ({
  name,
  tripId,
  timesBought,
  quantity: null,
  unit: null,
});
const names = (things: { name: string }[]) => things.map(({ name }) => name);

describe("pickSuggestions", () => {
  it("suggests each thing once, and nothing that is on a list", () => {
    const picked = pickSuggestions({
      low: [{ name: "Milk" }, { name: "Oil" }],
      out: [{ name: "oil" }, { name: "Rice" }],
      before: [bought("Rice", "b"), bought("Soap", "b"), bought("Tea", "a", 5), bought("Milk", "a")],
      wanted: [{ name: "MILK" }],
    });
    expect(names(picked.runningLow)).toEqual(["Oil"]);
    expect(names(picked.ranOut)).toEqual(["Rice"]);
    expect(names(picked.boughtBefore)).toEqual(["Tea", "Soap"]);
    expect(names(picked.lastShop)).toEqual(["Rice", "Soap"]);
  });
});

describe("suggestPutAwayLine", () => {
  const milk: KnownProduct = {
    id: "milk",
    name: "Milk",
    categoryId: "dairy",
    defaultUnit: "l",
    quantity: 1,
    locationId: "fridge",
    lastAmount: { quantity: 4, unit: "l" },
    timesAdded: 3,
  };
  const item: ShoppingItem = {
    id: "item",
    name: "Milk",
    productId: "milk",
    categoryId: "dairy",
    categoryName: "Dairy",
    quantity: null,
    unit: null,
    note: null,
    boughtAt: "2026-12-28T10:00:00Z",
    boughtBy: null,
  };
  const help = { products: [milk], notTracked: new Set<string>(), addedAlready: [], today: "2026-12-28" };

  it("fills in the shelf and last time's amount, and says it is a guess", () => {
    expect(suggestPutAwayLine(item, help)).toMatchObject({
      action: "add",
      quantity: 4,
      unit: "l",
      isGuess: true,
      locationId: "fridge",
    });
  });

  it("goes by the amount on the list when there is one", () => {
    const line = suggestPutAwayLine({ ...item, quantity: 2, unit: "l" }, help);
    expect(line).toMatchObject({ quantity: 2, unit: "l" });
    expect(line.isGuess).toBeFalsy();
  });

  it("asks when it was added already, by a receipt or by hand", () => {
    const addedAlready = [{ productId: "milk", purchasedOn: "2026-12-28" }];
    expect(suggestPutAwayLine(item, { ...help, addedAlready }).action).toBe("");
  });

  it("remembers what the household doesn't keep in its inventory", () => {
    const soap = { ...item, name: "Dish soap", productId: null };
    expect(suggestPutAwayLine(soap, { ...help, notTracked: new Set(["dish soap"]) }).action).toBe("keep");
    expect(suggestPutAwayLine(soap, help)).toMatchObject({ action: "add", locationId: "" });
  });
});
