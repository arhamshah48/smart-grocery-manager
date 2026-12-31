import { describe, expect, it } from "vitest";
import { findSameProduct, suggestProducts } from "@/lib/utilities/match-products";

const products = ["Milk", "Coconut milk", "Bananas", "Green peas", "Tomatoes", "Crème fraîche", "Eggs"].map(
  (name) => ({ name }),
);
const same = (name: string) => findSameProduct(name, products)?.name;
const similar = (name: string) => suggestProducts(name, products).map(({ name: found }) => found);

describe("findSameProduct", () => {
  it("looks past capitals, plurals, accents and sizes", () => {
    expect(same("MILK 2% 4L")).toBe("Milk");
    expect(same("banana")).toBe("Bananas");
    expect(same("TOMATO")).toBe("Tomatoes");
    expect(same("creme fraiche 250 ml")).toBe("Crème fraîche");
  });

  it("doesn't mistake one thing for another", () => {
    expect(same("Almond milk")).toBeUndefined();
    expect(same("Milk coconut")).toBe("Coconut milk");
    expect(same("Milkshake")).toBeUndefined();
    expect(same("12345")).toBeUndefined();
    expect(same("")).toBeUndefined();
  });
});

describe("suggestProducts", () => {
  it("offers what shares a word, closest first", () => {
    expect(similar("Oat milk")).toEqual(["Milk", "Coconut milk"]);
    expect(similar("Large eggs")).toEqual(["Eggs"]);
  });

  it("knows a colour doesn't make two things alike", () => {
    expect(similar("Pepper green")).toEqual([]);
  });
});
