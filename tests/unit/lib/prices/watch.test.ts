import { describe, expect, it } from "vitest";
import { rankOffers } from "@/lib/prices/compare";
import { comparableValue } from "@/lib/prices/watch";

const offer = (store: string, price: number, grams?: number) => ({
  store,
  product: "Rice",
  price,
  ...(grams && { pack: { quantity: grams, unit: "g" as const } }),
});

describe("comparableValue", () => {
  it("goes by weight, so a smaller pack isn't a drop", () => {
    const [big] = rankOffers([offer("Walmart", 10, 2000)]);
    const [small] = rankOffers([offer("Walmart", 6, 1000)]);
    expect(comparableValue(big!)).toEqual({ value: 0.5, unit: "g" });
    expect(comparableValue(small!)).toEqual({ value: 0.6, unit: "g" });
  });

  it("goes by the price when nobody says how much is in it", () => {
    expect(comparableValue(rankOffers([offer("Walmart", 3.49)])[0]!)).toEqual({ value: 3.49, unit: "each" });
  });
});
