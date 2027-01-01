import "server-only";
import { z } from "zod";
import { storePricesEnv } from "@/lib/env";
import type { Offer } from "@/lib/prices/compare";
import { isSameThing } from "@/lib/prices/match";
import { readPack } from "@/lib/prices/pack";
import type { StorePriceSource } from "./store-price-source";

/**
 * HuntPrice collects the prices on the websites of Canadian stores once a week, and has an open
 * API. It is free and promises nothing, so the app has to work the same without it.
 */
const TIMEOUT_MS = 10_000;
const HALF_A_DAY_S = 43_200;

const text = z.string().catch("");
const responseSchema = z.object({
  last_updated: text,
  stores: z
    .array(
      z.object({
        store: z.string().min(1).max(60),
        address: text,
        found_items: z
          .array(
            z.object({
              product_name: z.string().min(1),
              unit_price: z.number().positive().max(10_000),
              size: text,
            }),
          )
          .catch([]),
      }),
    )
    .max(50),
});

export const huntPrice: StorePriceSource = {
  currencyCode: "CAD",

  async find(item, city) {
    const { url, userAgent } = storePricesEnv();
    const response = await fetch(`${url}/api/v1/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": userAgent },
      body: JSON.stringify({ items: [{ name: item, qty: 1 }], city, ranking_mode: "value" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Prices change once a week, and the answer is the same for everyone.
      next: { revalidate: HALF_A_DAY_S },
    });
    if (!response.ok) {
      throw Object.assign(new Error("HuntPrice refused the request"), { status: response.status });
    }
    return readPrices(await response.json(), item);
  },
};

export function readPrices(body: unknown, item: string): { offers: Offer[]; updatedOn?: string } {
  const { stores, last_updated } = responseSchema.parse(body);
  const offers = stores.flatMap(({ store, address, found_items }) => {
    const found = found_items.find(({ product_name }) => isSameThing(item, product_name));
    if (!found) return [];
    const { product_name, unit_price, size } = found;
    return {
      store: storeName(store, address),
      product: productName(product_name),
      price: unit_price,
      pack: readPack(size, product_name, unit_price),
    };
  });
  return { offers, updatedOn: readDate(last_updated) };
}

/** Chains have other names in some cities: "Loblaws" at "Maxi, 4325 Rue Saint-Denis" is a Maxi. */
function storeName(chain: string, address: string): string {
  const [first = ""] = address.split(",");
  const isName = address.includes(",") && /^\p{L}[^\d]{1,40}$/u.test(first) && !first.includes(chain);
  return isName ? first.trim() : chain;
}

/** Without the label's other lines: where it was made, its size and its price for each 100 g. */
function productName(name: string): string {
  const lines = name.split("\n").map((line) => line.replace(/\s+/g, " ").trim());
  const telling = lines.filter((line) => line && !/^prepared in |\$\d/i.test(line));
  return (telling.length > 0 ? telling : lines).join(" ").trim().slice(0, 100);
}

/** "December 27, 2026" */
function readDate(text: string): string | undefined {
  const time = Date.parse(`${text} UTC`);
  return Number.isNaN(time) ? undefined : new Date(time).toISOString().slice(0, 10);
}
