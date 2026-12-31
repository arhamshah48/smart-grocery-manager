import { describe, expect, it } from "vitest";
import { parseShoppingText, withOwnNames } from "@/lib/utilities/shopping-text";

describe("parseShoppingText", () => {
  it("splits what someone types into things", () => {
    expect(parseShoppingText("milk, eggs;  olive   oil\nbread,,")).toEqual([
      { name: "Milk" },
      { name: "Eggs" },
      { name: "Olive oil" },
      { name: "Bread" },
    ]);
    expect(parseShoppingText(" , ")).toEqual([]);
  });

  it.each([
    ["2 kg apples", { name: "Apples", quantity: 2, unit: "kg" }],
    ["500g of flour", { name: "Flour", quantity: 500, unit: "g" }],
    ["3 avocados", { name: "Avocados", quantity: 3, unit: "item" }],
    ["2x milk", { name: "Milk", quantity: 2, unit: "item" }],
    ["milk 4L", { name: "Milk", quantity: 4, unit: "l" }],
    ["eggs x12", { name: "Eggs", quantity: 12, unit: "item" }],
    ["1,5 kg potatoes", { name: "Potatoes", quantity: 1.5, unit: "kg" }],
    ["1/2 lb ham", { name: "Ham", quantity: 0.5, unit: "lb" }],
  ])("reads the amount in %s", (text, item) => {
    expect(parseShoppingText(text)).toEqual([item]);
  });

  it.each(["2% milk", "Vitamin D 1000", "7up", "0 sugar cola", "1/0 kg nothing"])(
    "leaves %s alone",
    (text) => {
      expect(parseShoppingText(text)[0]).toEqual({ name: text });
    },
  );

  it("keeps the first of two with the same name", () => {
    expect(parseShoppingText("milk, 2 Milk")).toEqual([{ name: "Milk" }]);
  });
});

describe("withOwnNames", () => {
  const products = [{ name: "Tomatoes" }, { name: "Milk" }];
  it("uses the household's name, but not for a different kind", () => {
    expect(withOwnNames([{ name: "Tomato", quantity: 2, unit: "item" }], products)).toEqual([
      { name: "Tomatoes", quantity: 2, unit: "item" },
    ]);
    expect(withOwnNames([{ name: "2% milk" }, { name: "Bread" }], products)).toEqual([
      { name: "2% milk" },
      { name: "Bread" },
    ]);
  });
});
