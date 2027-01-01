import { afterEach, describe, expect, it, vi } from "vitest";
import { ALL_PRICE_CITIES, priceCityOf } from "@/constants/price-cities";
import { priceCitySchema } from "@/lib/validation/prices";
import { huntPrice, readPrices } from "@/services/prices/huntprice";

const store = (name: string, address: string, product?: string, more: object = {}) => ({
  store: name,
  address,
  found_items: product ? [{ product_name: product, unit_price: 2, size: "500 g", ...more }] : [],
});
const answer = (...stores: unknown[]) => ({ stores, last_updated: "December 27, 2026" });
const names = (...stores: unknown[]) =>
  readPrices(answer(...stores), "okra").offers.map(({ store }) => store);

describe("readPrices", () => {
  it("keeps the price, the size and a readable name", () => {
    const label = "Prepared in Canada\n\nDivya  Okra\n\n500 g, $0.40/100g";
    expect(readPrices(answer(store("Loblaws", "60 Carlton St, Toronto, ON", label)), "okra")).toEqual({
      offers: [{ store: "Loblaws", product: "Divya Okra", price: 2, pack: { quantity: 500, unit: "g" } }],
      updatedOn: "2026-12-27",
    });
  });

  it("calls a store what its sign says", () => {
    expect(
      names(
        store("Loblaws", "Maxi, 4325 Rue Saint-Denis, Montreal, QC", "Okra"),
        store("Sobeys", "IGA, 4885 Rue Van Horne, Montreal, QC", "Okra"),
        store("Metro", "444 Yonge St (College Park), Toronto, ON", "Okra"),
        store("Voila", "Voila Toronto GTA Hub", "Okra"),
      ),
    ).toEqual(["Maxi", "IGA", "Metro", "Voila"]);
  });

  it("leaves out stores that don't have it, or have something else", () => {
    expect(names(store("A", ""), store("B", "", "Okra Fries"), store("C", "", "Okra"))).toEqual(["C"]);
  });

  it("copes with missing details, and refuses an answer it doesn't know", () => {
    expect(
      readPrices({ stores: [store("A", "", "Okra", { size: null })], last_updated: null }, "okra"),
    ).toEqual({
      offers: [{ store: "A", product: "Okra", price: 2, pack: undefined }],
      updatedOn: undefined,
    });
    expect(
      names({ store: "A", address: null, found_items: [{ product_name: "Okra", unit_price: 0 }] }),
    ).toEqual([]);
    expect(() => readPrices({ error: "no" }, "okra")).toThrow();
  });
});

describe("find", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends only what it is and the city", async () => {
    const fetch = vi.fn(async () => Response.json(answer()));
    vi.stubGlobal("fetch", fetch);
    await huntPrice.find("okra", "Toronto, ON");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/compare$/);
    expect(JSON.parse(String(init.body))).toEqual({
      items: [{ name: "okra", qty: 1 }],
      city: "Toronto, ON",
      ranking_mode: "value",
    });
    expect(Object.keys(init.headers as object).sort()).toEqual(["Content-Type", "User-Agent"]);
  });

  it("throws when it is refused", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 503 }));
    await expect(huntPrice.find("okra", "Toronto, ON")).rejects.toMatchObject({ status: 503 });
  });
});

describe("the city", () => {
  it("has to be one the service knows, or nothing", () => {
    expect(priceCitySchema.safeParse({ city: "" }).success).toBe(true);
    expect(priceCitySchema.safeParse({ city: ALL_PRICE_CITIES[0] }).success).toBe(true);
    expect(priceCitySchema.safeParse({ city: "Springfield" }).success).toBe(false);
  });

  it("only counts in its own country", () => {
    expect(priceCityOf({ countryCode: "CA", priceCity: "Ottawa, ON" })).toBe("Ottawa, ON");
    expect(priceCityOf({ countryCode: "US", priceCity: "Ottawa, ON" })).toBeUndefined();
    expect(priceCityOf({ countryCode: "CA", priceCity: null })).toBeUndefined();
  });
});
