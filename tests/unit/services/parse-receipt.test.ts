import { describe, expect, it } from "vitest";
import { dateOrderFor, parseReceipt } from "@/services/receipts/parse-receipt";

const read = (text: string, options: Partial<Parameters<typeof parseReceipt>[1]> = {}) =>
  parseReceipt(
    text
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => ({ text: line, confidence: 95 })),
    { today: "2026-12-31", dateOrder: "ymd", ...options },
  );
const summary = (text: string) =>
  read(text).items.map(({ name, quantity, unit, lineTotal }) => [name, quantity, unit, lineTotal]);

describe("a receipt with codes, sections and weights under each item", () => {
  const receipt = read(`
         CORNER GROCER #1042
         100 QUEEN ST W
        TORONTO ON M5H 2N2
          416-555-0142
21-GROCERY
06038318640  MILK 2% 4L       MRJ      6.49
(2)05574236  BLACK BEANS 540ML MRJ
2 @ $1.49                              2.98
27-PRODUCE
4011         BANANAS          MRJ
0.845 kg @ $1.52/kg                    1.28
31-MEATS
22841930     CHICKEN THIGH    MRJ     11.27
41-HOME
05870313     DISH SOAP        HMRJ     3.99
SUBTOTAL                              26.01
H=HST 13%         3.99 @ 13.000%       0.52
TOTAL                                 26.53
VISA           ************4242       26.53
DateTime: 26/12/28 17:42:09`);

  it("finds every item with its amount and price", () => {
    expect(
      receipt.items.map(({ name, quantity, unit, lineTotal }) => [name, quantity, unit, lineTotal]),
    ).toEqual([
      ["Milk 2%", 4, "l", 6.49],
      ["Black beans", 1080, "ml", 2.98],
      ["Bananas", 0.845, "kg", 1.28],
      ["Chicken thigh", 1, "item", 11.27],
      ["Dish soap", 1, "item", 3.99],
    ]);
    expect(receipt.items.some(({ isUncertain }) => isUncertain)).toBe(false);
  });

  it("finds the store, date, tax and total", () => {
    expect(receipt).toMatchObject({
      storeName: "Corner Grocer",
      purchasedOn: "2026-12-28",
      taxes: [{ label: "HST", amount: 0.52 }],
      discountTotal: 0,
      total: 26.53,
    });
  });
});

describe("a receipt with dollar signs, savings and weights above each item", () => {
  const receipt = read(`
           MAPLE MARKET
        2300 YONGE STREET
        HST# 12345 6789 RT0001
12/28/2026   6:15 PM   REG 4  CSH 118
SOURDOUGH LOAF                 $5.49
LARGE EGGS                     $4.29
  0.455 kg @ $8.80/kg
APPLES HONEYCRISP              $4.00
CHEDDAR OLD 400G               $8.99
  SAVINGS                     -$2.00
SPARKLING WATER                $4.99 H
DEPOSIT                        $0.60
YOU SAVED                      $2.00
SUB-TOTAL                     $26.36
GST 5%                         $0.25
PST 7%                         $0.35
TOTAL                         $26.96
MASTERCARD                    $26.96
CHANGE                         $0.00`);

  it("gives the weight to the item below it", () => {
    expect(
      receipt.items.map(({ name, quantity, unit, lineTotal }) => [name, quantity, unit, lineTotal]),
    ).toEqual([
      ["Sourdough loaf", 1, "item", 5.49],
      ["Large eggs", 1, "item", 4.29],
      ["Apples honeycrisp", 0.455, "kg", 4],
      ["Cheddar old", 400, "g", 8.99],
      ["Sparkling water", 1, "item", 4.99],
      ["Deposit", 1, "item", 0.6],
    ]);
  });

  it("counts savings once and keeps each tax", () => {
    expect(receipt).toMatchObject({
      storeName: "Maple Market",
      purchasedOn: "2026-12-28",
      discountTotal: 2,
      taxes: [
        { label: "GST", amount: 0.25 },
        { label: "PST", amount: 0.35 },
      ],
      total: 26.96,
    });
  });

  it("uses the total to tell money off from a reminder about it", () => {
    expect(read("BREAD 5.00\nSAVINGS 2.00\nTOTAL 3.00").discountTotal).toBe(2);
    expect(read("BREAD 5.00\nYOU SAVED 2.00\nTOTAL 5.00").discountTotal).toBe(0);
  });

  it("knows a deposit isn't groceries", () => {
    expect(receipt.items.filter(({ isCharge }) => isCharge).map(({ name }) => name)).toEqual(["Deposit"]);
  });
});

describe("items", () => {
  it.each([
    ["TOMATOES 2 AT 1 FOR 3.47   6.94 D", ["Tomatoes", 2, "item", 6.94]],
    ["YOGURT 750G 2 @ 2/$9.00  9.00", ["Yogurt", 1500, "g", 9]],
    ["RICE 1,5KG 12,99", ["Rice", 1.5, "kg", 12.99]],
    ["OLIVE OIL 062891542001 9.99", ["Olive oil", 1, "item", 9.99]],
    ["CRÈME FRAÎCHE 3.49", ["Crème fraîche", 1, "item", 3.49]],
  ])("reads %s", (line, expected) => {
    expect(summary(line)).toEqual([expected]);
  });

  it("puts a count under an item that already has its price with that item", () => {
    expect(summary("AVOCADO   3.98\n2 @ 1.99\nLEMON   0.99")).toEqual([
      ["Avocado", 2, "item", 3.98],
      ["Lemon", 1, "item", 0.99],
    ]);
  });

  it("marks lines the reader or the sums are unsure of", () => {
    const { items } = parseReceipt(
      [
        { text: "MILK 6.49", confidence: 95 },
        { text: "CH3DD4R 8.99", confidence: 60 },
        { text: "BEANS 2 @ 1.49 3.98", confidence: 95 },
      ],
      { today: "2026-12-31", dateOrder: "ymd" },
    );
    expect(items.map(({ isUncertain }) => isUncertain)).toEqual([false, true, true]);
  });

  it("ignores payments and anything after the total", () => {
    expect(summary("BREAD 3.00\nTOTAL 3.00\nCASH 5.00\nCHANGE 2.00\nPOINTS VALUE 1.00")).toEqual([
      ["Bread", 1, "item", 3],
    ]);
  });

  it("does not mistake a line about the total for the total", () => {
    expect(read("BREAD 3.00\nTOTAL SAVINGS 1.00\nT0TAL 3.00").total).toBe(3);
  });

  it("finds nothing in a page that isn't a receipt", () => {
    expect(read("Dear customer,\nThank you for your letter.")).toMatchObject({ items: [], total: undefined });
  });
});

describe("dates", () => {
  const dateOf = (text: string, options?: Partial<Parameters<typeof parseReceipt>[1]>) =>
    read(text, options).purchasedOn;

  it.each([
    ["2026-12-30 14:02", "2026-12-30"],
    ["DATE 30/12/2026", "2026-12-30"],
    ["Dec 5, 2026", "2026-12-05"],
    ["05 DEC 26", "2026-12-05"],
    ["26.12.05", "2026-12-05"],
  ])("reads %s", (text, expected) => {
    expect(dateOf(text)).toBe(expected);
  });

  it("follows the household's own way of writing dates when both readings are possible", () => {
    expect(dateOf("03/04/2026", { dateOrder: "mdy" })).toBe("2026-03-04");
    expect(dateOf("03/04/2026", { dateOrder: "dmy" })).toBe("2026-04-03");
  });

  it("offers the more recent day when nothing settles it, and never one in the future", () => {
    expect(dateOf("03/04/2026")).toBe("2026-04-03");
    expect(dateOf("03/04/2026", { today: "2026-03-10" })).toBe("2026-03-04");
  });

  it("skips dates that don't exist or haven't happened", () => {
    expect(dateOf("RETURN BY 2027-01-30\n2026-02-30")).toBeUndefined();
  });

  it("knows how a language writes dates", () => {
    expect(["en-US", "en-GB", "en-CA"].map(dateOrderFor)).toEqual(["mdy", "dmy", "ymd"]);
  });
});
