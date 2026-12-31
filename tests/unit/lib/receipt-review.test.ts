import { describe, expect, it } from "vitest";
import { compareWithTotal, wasAddedByHand } from "@/lib/utilities/receipt-review";
import { receiptReviewSchema } from "@/lib/validation/receipts";

describe("compareWithTotal", () => {
  it("adds up in cents", () => {
    expect(compareWithTotal({ lines: [0.1, 0.2], taxes: [], discount: 0, total: 0.3 })).toBe(0);
    expect(compareWithTotal({ lines: [5.49, 8.99], taxes: [0.65], discount: 2, total: 13.13 })).toBe(0);
  });

  it("accepts prices that already include the tax", () => {
    expect(compareWithTotal({ lines: [12], taxes: [2], discount: 0, total: 12 })).toBe(0);
  });

  it("says which way it is out", () => {
    expect(compareWithTotal({ lines: [10], taxes: [1], discount: 0, total: 10.5 })).toBe(0.5);
    expect(compareWithTotal({ lines: [10], taxes: [], discount: 0, total: 12.25 })).toBe(-2.25);
  });
});

describe("wasAddedByHand", () => {
  const added = [{ productId: "milk", purchasedOn: "2026-12-28" }];
  it("allows a day either side", () => {
    expect(wasAddedByHand("milk", "2026-12-29", added)).toBe(true);
    expect(wasAddedByHand("milk", "2026-12-30", added)).toBe(false);
    expect(wasAddedByHand("eggs", "2026-12-28", added)).toBe(false);
    expect(wasAddedByHand(undefined, "2026-12-28", added)).toBe(false);
    expect(wasAddedByHand("milk", "", added)).toBe(false);
  });
});

describe("receiptReviewSchema", () => {
  const id = "a0000000-0000-4000-8000-000000000001";
  const add = {
    itemId: id,
    action: "add",
    name: " Milk ",
    quantity: "4",
    unit: "l",
    lineTotal: "6,49",
    locationId: id,
    categoryId: id,
    dateType: "best_before",
    useByDate: "",
  };
  const review = {
    storeName: "",
    purchasedOn: "2026-12-28",
    taxes: [{ label: "HST", amount: "0.52" }],
    discountTotal: "",
    total: "6.49",
    lines: [add],
  };
  const errorsIn = (input: unknown) => {
    const result = receiptReviewSchema.safeParse(input);
    return Object.fromEntries(
      (result.error?.issues ?? []).map(({ path, message }) => [path.join("."), message]),
    );
  };

  it("turns what was typed into what the database takes, and accepts its own output", () => {
    const parsed = receiptReviewSchema.parse(review);
    expect(parsed).toMatchObject({
      storeName: undefined,
      discountTotal: 0,
      total: 6.49,
      lines: [{ action: "add", name: "Milk", quantity: 4, lineTotal: 6.49, useByDate: undefined }],
    });
    expect(receiptReviewSchema.parse(parsed)).toEqual(parsed);
  });

  it("points at the line that is missing something", () => {
    expect(errorsIn({ ...review, lines: [add, { ...add, locationId: "", quantity: "" }] })).toEqual({
      "lines.1.locationId": "Choose a place.",
      "lines.1.quantity": "Enter an amount.",
    });
    expect(errorsIn({ ...review, lines: [{ ...add, action: "" }] })).toEqual({
      "lines.0.action": "Choose what to do with this line.",
    });
  });

  it("only asks for what the answer needs", () => {
    const rest = { ...add, quantity: "", locationId: "" };
    expect(errorsIn({ ...review, lines: [{ ...rest, action: "keep" }] })).toEqual({});
    expect(errorsIn({ ...review, lines: [{ ...rest, name: "", lineTotal: "?", action: "ignore" }] })).toEqual(
      {},
    );
  });

  it("drops empty taxes, but not the name of one that was paid", () => {
    expect(receiptReviewSchema.parse({ ...review, taxes: [{ label: "", amount: "" }] }).taxes).toEqual([]);
    expect(errorsIn({ ...review, taxes: [{ label: "", amount: "1" }] })).toEqual({
      "taxes.0.label": "Enter which tax.",
    });
  });

  it("needs a date, a total and a line", () => {
    expect(Object.keys(errorsIn({ ...review, purchasedOn: "", total: "", lines: [] })).sort()).toEqual([
      "lines",
      "purchasedOn",
      "total",
    ]);
  });
});
