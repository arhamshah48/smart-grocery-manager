import { describe, expect, it } from "vitest";
import { type Offer, rankOffers, summariseStores } from "@/lib/prices/compare";
import { isSameThing } from "@/lib/prices/match";
import { readPack } from "@/lib/prices/pack";

// Names and sizes as the price service really gives them.
describe("isSameThing", () => {
  it.each([
    ["plantains", "Plantain, Sold in Singles, 0.25 - 0.35 KG"],
    ["plantains", "Banana Plantain 1 Count"],
    ["toor dal", "Aman's Toor Daal"],
    ["atta", "Pillsbury Multi Grain Atta Flour"],
    ["ghee", "Nanak's Medium Pure Desi Ghee Clarified Butter"],
    ["milk", "Neilson Skim Milk Carton"],
    ["green peas", "Best Buy Frozen Green Peas"],
    ["greek yogurt", "IRRÉSISTIBLE 0% Plain Greek Yogurt 750 g"],
    ["paper towels", "Bounty P24 Plus Select-A-Size Paper Towels"],
    ["tomato soup", "Campbell's Tomato Soup"],
  ])("takes %s to be %s", (wanted, product) => {
    expect(isSameThing(wanted, product)).toBe(true);
  });

  it.each([
    ["plantains", "Big Banana Frozen Plantain Tostones"],
    ["bananas", "MR. GARDEN Banana Apple And Carrot Juice Mix 750 mL"],
    ["bananas", "Banana Plantain 1 Count"],
    ["atta", "Italian Ciabatta Buns"],
    ["milk", "Dairyland Dahi"],
    ["milk", "Cadbury Dairy Milk Chocolate Bar"],
    ["paneer", "Aloo Paneer Paratha"],
    ["whole wheat bread", "LA MILANAISE Organic Whole Wheat Bread Flour 2 kg"],
    ["tomatoes", "Campbell's Tomato Soup"],
    ["cauliflower", "Fresh Cut Broccoli Cauliflower Carrot"],
    ["dish soap", "Knorr Sidekicks Creamy Chicken Fusilli Pasta Side Dish"],
    ["", "Banana"],
  ])("doesn't take %s to be %s", (wanted, product) => {
    expect(isSameThing(wanted, product)).toBe(false);
  });
});

describe("readPack", () => {
  it.each([
    ["341 g", "Paneer", 5.79, { quantity: 341, unit: "g" }],
    ["4.54 kg (10 lb)", "Basmati Rice", 4.99, { quantity: 4.54, unit: "kg" }],
    ["24 x 310g", "Cut okra", 15, { quantity: 7440, unit: "g" }],
    ["1 ea", "Great Value Frozen Green Peas, 750 g", 3.37, { quantity: 750, unit: "g" }],
    ["1 ea", "A2 MILK®3.25% MF 1.5 L", 7.53, { quantity: 1.5, unit: "l" }],
    ["/lb", "Bulk cluster tomatoes", 2.24, { quantity: 1, unit: "lb" }],
    ["LB", "Sweet Potato", 1.49, { quantity: 1, unit: "lb" }],
    ["1 ea", "Plantain, 0.25 - 0.35 KG", 1.04, { quantity: 0.3, unit: "kg", isEstimate: true }],
    ["6.55/kg", "Tomatoes", 2.97, { quantity: 0.453, unit: "kg", isEstimate: true }],
    ["1 ea", "Plantains\n\n$4.41/1kg $2.00/1lb", 0.77, { quantity: 0.175, unit: "kg", isEstimate: true }],
  ])("reads %s on %s", (size, product, price, pack) => {
    expect(readPack(size, product, price)).toEqual(pack);
  });

  it.each([
    ["1 Unit (est.)", "Okra"],
    ["", "Cauliflower"],
    ["12 = 24'S", "Absorbent Paper Towels"],
    ["0 g", "Nothing"],
  ])("doesn't guess from %s on %s", (size, product) => {
    expect(readPack(size, product, 2)).toBeUndefined();
  });
});

describe("rankOffers", () => {
  const offer = (store: string, price: number, quantity?: number, unit: "g" | "ml" = "g"): Offer => ({
    store,
    product: "Rice",
    price,
    pack: quantity ? { quantity, unit } : undefined,
  });
  const order = (offers: Offer[]) => rankOffers(offers).map(({ store }) => store);

  it("puts the best price by weight first, not the smallest bag", () => {
    const ranked = rankOffers([offer("Small", 0.98, 150), offer("Large", 9.64, 4540)]);
    expect(ranked.map(({ store }) => store)).toEqual(["Large", "Small"]);
    expect(ranked[0]?.per100?.price).toBeCloseTo(0.212, 3);
  });

  it("puts what can't be compared last, lowest price first", () => {
    expect(
      order([offer("B", 2), offer("Canned", 1, 796, "ml"), offer("A", 9, 1000), offer("C", 8, 500)]),
    ).toEqual(["A", "C", "Canned", "B"]);
  });

  it("goes by the price when no size is known", () => {
    expect(order([offer("B", 2.99), offer("A", 1.99)])).toEqual(["A", "B"]);
  });

  it("leaves out a price that can't be right", () => {
    expect(order([offer("A", 5, 500), offer("B", 6, 500), offer("Wrong", 1.5, 7440)])).toEqual(["A", "B"]);
  });

  it("takes nothing for nothing", () => expect(rankOffers([])).toEqual([]));

  it("counts what each store has and where it is cheapest", () => {
    const rice = [offer("A", 1), offer("B", 2)];
    const okra = [offer("B", 1)];
    const milk = [offer("B", 1), offer("C", 2)];
    expect(summariseStores([rice, okra, milk])).toEqual([
      { store: "B", has: 3, cheapest: 2 },
      { store: "A", has: 1, cheapest: 1 },
      { store: "C", has: 1, cheapest: 0 },
    ]);
  });
});
