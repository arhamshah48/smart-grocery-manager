import { describe, expect, it } from "vitest";
import { inventoryPath } from "@/lib/utilities/inventory-path";
import {
  addGroceriesSchema,
  amountSchema,
  dateWarningsSchema,
  inventoryFiltersSchema,
  productSchema,
} from "@/lib/validation/inventory";

const ID = "7c1d3c3e-5b0f-4c39-9d5a-2f6f0f4f7f10";
const groceries = {
  productName: "  Oat milk ",
  quantity: "1.5",
  unit: "l",
  locationId: ID,
  categoryId: ID,
  dateType: "best_before",
  useByDate: "2027-01-31",
  purchasedOn: "",
  brand: " ",
  price: "4.99",
  notes: "",
};

const message = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("amounts", () => {
  const read = (quantity: unknown) => amountSchema.safeParse({ quantity, unit: "kg" });

  it.each([
    ["1.5", 1.5],
    [" 2 ", 2],
    ["1,5", 1.5],
    ["0.001", 0.001],
    [3, 3],
  ])("reads %j", (typed, expected) => {
    expect(read(typed).data?.quantity).toBe(expected);
  });

  it.each([
    ["", "Enter an amount."],
    [undefined, "Enter an amount."],
    ["0", "Enter an amount above zero."],
    ["-1", "Enter a number, like 1.5."],
    ["1e3", "Enter a number, like 1.5."],
    ["0.0001", "Enter a number, like 1.5."],
    ["1,500", "Enter a number, like 1.5."],
    ["999999999", "Enter a number, like 1.5."],
    ["Infinity", "Enter a number, like 1.5."],
  ])("refuses %j with one clear message", (typed, expected) => {
    const result = read(typed);
    expect(message(result)).toBe(expected);
    expect(result.error?.issues).toHaveLength(1);
  });
});

describe("adding groceries", () => {
  it("tidies what was typed and leaves out what wasn't", () => {
    expect(addGroceriesSchema.parse(groceries)).toEqual({
      productName: "Oat milk",
      quantity: 1.5,
      unit: "l",
      locationId: ID,
      categoryId: ID,
      dateType: "best_before",
      useByDate: "2027-01-31",
      purchasedOn: undefined,
      brand: undefined,
      price: 4.99,
      notes: undefined,
    });
  });

  it("accepts its own output, because the server checks what the browser already read", () => {
    const once = addGroceriesSchema.parse(groceries);
    expect(addGroceriesSchema.parse(once)).toEqual(once);
  });

  it.each([
    ["useByDate", "2027-02-30", "Enter a full date."],
    ["useByDate", "0027-01-31", "Enter a full date."],
    ["price", "4.999", "Enter a number, like 4.99."],
    ["productName", "   ", "Enter what it is."],
    ["productName", "x".repeat(81), "Use 80 characters or fewer."],
    ["locationId", "", "Choose a place."],
  ])("refuses %s of %j", (field, value, expected) => {
    expect(message(addGroceriesSchema.safeParse({ ...groceries, [field]: value }))).toBe(expected);
  });
});

describe("a product's low amount", () => {
  const read = (lowStockQuantity: string) =>
    productSchema.safeParse({ name: "Rice", categoryId: ID, defaultUnit: "kg", lowStockQuantity });

  it("can be left empty, but not zero", () => {
    expect(read("").data?.lowStockQuantity).toBeUndefined();
    expect(read("2").data?.lowStockQuantity).toBe(2);
    expect(message(read("0"))).toBe("Enter an amount above zero, or leave it empty.");
  });
});

describe("date warnings", () => {
  it("need urgent to come after soon", () => {
    expect(dateWarningsSchema.parse({ urgentDays: "2", soonDays: "7" })).toEqual({
      urgentDays: 2,
      soonDays: 7,
    });
    for (const [urgentDays, soonDays] of [
      ["7", "7"],
      ["0", "7"],
      ["2", "61"],
      ["", "7"],
      ["1.5", "7"],
    ]) {
      expect(dateWarningsSchema.safeParse({ urgentDays, soonDays }).success).toBe(false);
    }
  });
});

describe("filters in the address", () => {
  const everything = inventoryFiltersSchema.parse({});

  it("fall back to showing everything when the address makes no sense", () => {
    expect(
      inventoryFiltersSchema.parse({
        q: ["a", "b"],
        category: "1 or 1=1",
        place: "",
        show: "secrets",
        sort: "price",
        page: "-4",
      }),
    ).toEqual(everything);
  });

  it("survive being written to the address and read back", () => {
    const filters = { ...everything, q: "50% & más", place: ID, show: "soon" as const, page: 3 };
    const address = new URL(inventoryPath(filters), "http://localhost");
    expect(inventoryFiltersSchema.parse(Object.fromEntries(address.searchParams))).toEqual(filters);
  });

  it("stay out of the address when nothing is chosen", () => {
    expect(inventoryPath(everything)).toBe("/inventory");
  });
});
