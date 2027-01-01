import { describe, expect, it } from "vitest";
import { splitEqually } from "@/lib/utilities/split-equally";
import { splitSchema } from "@/lib/validation/splits";

describe("splitEqually", () => {
  it.each([
    [21.3, 3, [7.1, 7.1, 7.1]],
    [10, 3, [3.34, 3.33, 3.33]],
    [0.05, 3, [0.02, 0.02, 0.01]],
    [0.01, 2, [0.01, 0]],
    [0.29, 2, [0.15, 0.14]],
    [5, 0, []],
  ])("%s between %s", (total, people, expected) => {
    expect(splitEqually(total, people)).toEqual(expected);
  });

  it("always adds up to the total", () => {
    for (let cents = 1; cents < 3_000; cents += 7) {
      for (let people = 2; people <= 9; people++) {
        const sum = splitEqually(cents / 100, people).reduce((all, one) => all + Math.round(one * 100), 0);
        expect(sum).toBe(cents);
      }
    }
  });
});

describe("splitSchema", () => {
  const [a, b] = ["11111111-0000-4000-8000-000000000001", "11111111-0000-4000-8000-000000000002"];
  const valid = { storeName: "", billedOn: "2026-12-30", total: "21.30", people: [a, b] };

  it("accepts a bill between two people", () => {
    expect(splitSchema.parse(valid)).toEqual({ ...valid, storeName: undefined, total: 21.3 });
  });

  it.each([
    ["no total", { total: "" }],
    ["a total of nothing", { total: "0" }],
    ["no day", { billedOn: "" }],
    ["one person", { people: [a] }],
    ["the same person twice", { people: [a, a] }],
  ])("refuses %s", (_, change) => {
    expect(splitSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});
