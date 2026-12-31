import { afterEach, describe, expect, it, vi } from "vitest";
import { openFoodFacts, readPack, readProduct } from "@/services/barcodes/open-food-facts";

const NAMES = ["product_name_en", "product_name"];
const HOUSEHOLD = { language: "en", measurementSystem: "metric" } as const;
const read = (product: unknown) => readProduct({ status: 1, product }, NAMES, "metric");

describe("readProduct", () => {
  it("picks out the name, brand, size and category", () => {
    expect(
      read({
        product_name: "Dairy maid  2% milk",
        product_name_en: "",
        brands: "Dairy Maid, Other",
        quantity: "2 L",
        categories_tags: ["en:dairies", "en:milks", "fr:unknown"],
      }),
    ).toEqual({
      name: "2% milk",
      brand: "Dairy Maid",
      pack: { quantity: 2, unit: "l" },
      categoryKey: "dairy",
    });
  });

  it("prefers the name in the household's language", () => {
    expect(read({ product_name: "Lait", product_name_en: "Milk" })?.name).toBe("Milk");
  });

  // As the real catalogue tags them, cut short.
  it.each([
    ["dairy", ["en:beverages", "en:dairies", "en:milks", "en:semi-skimmed-milks"]],
    ["frozen", ["en:plant-based-foods", "en:frozen-foods", "en:vegetables", "en:frozen-leeks"]],
    ["canned", ["en:canned-foods", "en:cereals-and-their-products", "en:canned-sweet-corn"]],
    ["snacks", ["en:snacks", "en:cereals-and-potatoes", "en:salty-snacks", "en:crisps"]],
    ["spices", ["en:fruits", "en:vegetable-oils", "en:tropical-fruits", "en:avocado-oils"]],
    ["fruits", ["en:plant-based-foods", "en:fruits", "en:kiwifruit"]],
    [undefined, ["en:dietary-supplements", "en:toString", "constructor"]],
  ])("finds the category %s", (key, categories_tags) => {
    expect(read({ product_name: "Something", categories_tags })?.categoryKey).toBe(key);
  });

  it("falls back to the size in numbers", () => {
    expect(read({ product_name: "Oats", product_quantity: "900", product_quantity_unit: "g" })?.pack).toEqual(
      {
        quantity: 900,
        unit: "g",
      },
    );
  });

  it("treats anything unusable as not found, or as missing", () => {
    expect(readProduct({ status: 0 }, NAMES, "metric")).toBeUndefined();
    expect(read({ brands: "Nameless" })).toBeUndefined();
    expect(read({ product_name: ["?"], quantity: 5 })).toBeUndefined();
    expect(read({ product_name: "Rice", brands: 7, quantity: {}, categories_tags: "x" })).toEqual({
      name: "Rice",
      brand: undefined,
      pack: undefined,
      categoryKey: undefined,
    });
  });

  it("keeps names to a length the form accepts", () => {
    expect(read({ product_name: "a".repeat(300) })?.name).toHaveLength(80);
  });
});

describe("readPack", () => {
  it.each([
    ["400g", 400, "g"],
    ["1,89 L", 1.89, "l"],
    ["6 x 355 ml", 2130, "ml"],
    ["33 cl", 330, "ml"],
    ["2 lbs", 2, "lb"],
    ["150 g (12x 12.5 g) e", 150, "g"],
    ["300 g Net 180 g Drained", 300, "g"],
    ["2.3 kg / 2.48 l (84 fl oz)", 2.3, "kg"],
  ])("reads %s", (text, quantity, unit) => {
    expect(readPack(text, "metric")).toEqual({ quantity, unit });
  });

  it("uses the household's own units when a package gives both", () => {
    expect(readPack("35.3 oz (1 kg)", "metric")).toEqual({ quantity: 1, unit: "kg" });
    expect(readPack("35.3 oz (1 kg)", "imperial")).toEqual({ quantity: 35.3, unit: "oz" });
    expect(readPack("16.9 FL OZ (500 mL)", "metric")).toEqual({ quantity: 500, unit: "ml" });
    expect(readPack("32 oz. (2 lb.) 907g", "metric")).toEqual({ quantity: 907, unit: "g" });
    expect(readPack("284 g (10 oz)", "imperial")).toEqual({ quantity: 10, unit: "oz" });
  });

  it("keeps the first when the second is something else, or missing", () => {
    expect(readPack("24 oz (30 g each)", "metric")).toEqual({ quantity: 24, unit: "oz" });
    expect(readPack("55 oz", "metric")).toEqual({ quantity: 55, unit: "oz" });
  });

  it.each([undefined, "", "12 eggs", "one litre", "0 g", "12 cans of 355 ml"])("gives up on %s", (text) => {
    expect(readPack(text, "metric")).toBeUndefined();
  });
});

describe("openFoodFacts.find", () => {
  afterEach(() => vi.unstubAllGlobals());
  const respondWith = (response: Response) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("asks for only what it uses, without saying who is asking", async () => {
    const fetch = respondWith(Response.json({ status: 1, product: { product_name: "Rice" } }));
    await expect(openFoodFacts.find("4006381333931", HOUSEHOLD)).resolves.toMatchObject({
      name: "Rice",
    });
    const [url, options] = fetch.mock.calls[0]!;
    expect(String(url)).toMatch(
      /\/api\/v2\/product\/4006381333931\.json\?fields=product_name_en,product_name,/,
    );
    expect(options?.headers).toEqual({
      "User-Agent": "grocery-inventory-app/1.0",
      Accept: "application/json",
    });
  });

  it("tells not having it from not answering", async () => {
    respondWith(new Response("{}", { status: 404 }));
    await expect(openFoodFacts.find("4006381333931", HOUSEHOLD)).resolves.toBeUndefined();
    respondWith(new Response("busy", { status: 503 }));
    await expect(openFoodFacts.find("4006381333931", HOUSEHOLD)).rejects.toThrow();
    respondWith(new Response("<html>", { status: 200 }));
    await expect(openFoodFacts.find("4006381333931", HOUSEHOLD)).rejects.toThrow();
  });
});
