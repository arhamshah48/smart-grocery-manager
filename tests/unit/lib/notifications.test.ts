import { describe, expect, it } from "vitest";
import { readArea, showsArea } from "@/lib/live/pages";
import { buildNotifications } from "@/lib/notifications/build";

const nothing = { today: "2027-01-04", locale: "en-CA", items: [], low: [], meals: [], prices: [] };
const milk = {
  id: "b1",
  productId: "p1",
  productName: "Milk",
  locationName: "Fridge",
  freshness: "soon",
  dateType: "best_before" as const,
  useByDate: "2027-01-07",
  daysLeft: 3,
};

describe("notifications", () => {
  it("say nothing when nothing needs attention", () => {
    expect(buildNotifications(nothing)).toEqual([]);
  });

  it("are new again when a date gets closer", () => {
    const [soon] = buildNotifications({ ...nothing, items: [milk] });
    const [urgent] = buildNotifications({
      ...nothing,
      items: [{ ...milk, freshness: "urgent", daysLeft: 1 }],
    });
    expect(soon).toMatchObject({
      title: "Milk: 3 days",
      detail: expect.stringMatching(/^Best before Jan\.? 7, Fridge$/),
    });
    expect(urgent!.key).not.toBe(soon!.key);
  });

  it("tell running low from gone, and mention it again another month", () => {
    const eggs = { id: "p2", name: "Eggs", quantity: 2, defaultUnit: "item" as const };
    const [low] = buildNotifications({ ...nothing, low: [eggs] });
    const [out] = buildNotifications({ ...nothing, low: [{ ...eggs, quantity: 0 }] });
    const [later] = buildNotifications({ ...nothing, today: "2027-02-01", low: [eggs] });
    expect([low!.title, out!.title]).toEqual(["Eggs: running low", "Eggs: none left"]);
    expect(new Set([low!.key, out!.key, later!.key]).size).toBe(3);
  });

  it("tell a price drop for two weeks, and again when there is another", () => {
    const oil = {
      id: "a1",
      name: "Olive oil",
      latest: {
        store: "Walmart",
        product: "Olive Oil",
        price: 8,
        pack: { quantity: 1, unit: "l" as const },
        currencyCode: "CAD",
      },
    };
    const on = (date: string) =>
      buildNotifications({ ...nothing, prices: [{ ...oil, drop: { percent: 20, on: date } }] });
    expect(buildNotifications({ ...nothing, prices: [oil] })).toEqual([]);
    expect(on("2027-01-04")).toMatchObject([
      { title: "Olive oil: 20% cheaper", detail: expect.stringMatching(/^\$8\.00 for 1.L at Walmart$/) },
    ]);
    expect(on("2027-01-03")[0]!.key).not.toBe(on("2027-01-04")[0]!.key);
    expect(on("2026-12-20")).toEqual([]);
  });

  it("warn at 80% of a budget and past it, without amounts", () => {
    const at = (spent: number) => buildNotifications({ ...nothing, budget: { spent, amount: 500 } });
    expect(at(399)).toEqual([]);
    expect(at(400)[0]!.title).toBe("80% of this month's budget is spent");
    expect(at(510)[0]!.title).toBe("Over this month's budget");
    expect(at(510)[0]!.key).not.toBe(at(400)[0]!.key);
    expect(JSON.stringify(at(510))).not.toMatch(/510|500/);
    expect(buildNotifications({ ...nothing, budget: { spent: 5, amount: 0 } })).toEqual([]);
  });

  it("name today's meals until they are cooked", () => {
    const meals = [
      { title: "Dal", isCooked: false },
      { title: "Toast", isCooked: true },
    ];
    expect(buildNotifications({ ...nothing, meals })).toMatchObject([{ detail: "Dal" }]);
    expect(buildNotifications({ ...nothing, meals: meals.slice(1) })).toEqual([]);
  });
});

describe("live updates", () => {
  it("reach the pages that show what changed, and no form", () => {
    for (const page of [
      "/dashboard",
      "/inventory",
      "/inventory/123",
      "/meal-planner",
      "/kitchen-assistant",
    ]) {
      expect(showsArea(page, "inventory"), page).toBe(true);
    }
    for (const page of [
      "/inventory/new",
      "/inventory/scan",
      "/meal-planner/1/cook",
      "/shopping/1/put-away",
      "/expenses/new",
      "/settings/food",
      "/kitchen-assistant/ask",
    ]) {
      for (const area of ["inventory", "shopping", "meals", "recipes", "money", "household"] as const) {
        expect(showsArea(page, area), `${page} ${area}`).toBe(false);
      }
    }
    expect(showsArea("/expenses", "money")).toBe(true);
    expect(showsArea("/shopping", "money")).toBe(false);
  });

  it("ignore messages they don't understand", () => {
    expect(readArea({ area: "meals" })).toBe("meals");
    for (const payload of [undefined, null, "meals", {}, { area: "everything" }]) {
      expect(readArea(payload)).toBeUndefined();
    }
  });
});
