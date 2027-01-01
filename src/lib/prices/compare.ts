import { convert } from "@/lib/recipes/amounts";
import type { Pack } from "./pack";

export interface Offer {
  store: string;
  product: string;
  price: number;
  pack?: Pack;
}
export interface RankedOffer extends Offer {
  /** What 100 g or 100 mL costs. Left out when it can't be compared with the others. */
  per100?: { price: number; unit: "g" | "ml" };
}

/** A tenth of what others ask is a mistake in the data, not a bargain. */
const TOO_GOOD = 0.25;

/**
 * Cheapest first, by weight or volume: a small bag always has a small price. Where no store says
 * how much is in it, the prices themselves are all there is to go by.
 */
export function rankOffers(offers: Offer[]): RankedOffer[] {
  const unit = commonUnit(offers);
  const ranked = offers.map((offer): RankedOffer => {
    const amount = unit && offer.pack && convert(offer.pack, unit);
    return amount ? { ...offer, per100: { price: (offer.price / amount) * 100, unit } } : offer;
  });
  const known = ranked.flatMap(({ per100 }) => per100?.price ?? []).sort((a, b) => a - b);
  const median = known[Math.floor(known.length / 2)];
  return ranked
    .filter(({ per100 }) => !per100 || known.length < 3 || per100.price >= median! * TOO_GOOD)
    .sort((a, b) =>
      a.per100 && b.per100
        ? a.per100.price - b.per100.price
        : Number(!a.per100) - Number(!b.per100) || a.price - b.price,
    );
}

/** Weight wins, because what is sold by volume next to it is usually the canned kind. */
function commonUnit(offers: Offer[]): "g" | "ml" | undefined {
  const count = (unit: "g" | "ml") => offers.filter(({ pack }) => pack && convert(pack, unit)).length;
  const [byWeight, byVolume] = [count("g"), count("ml")];
  if (byWeight >= 2 || (byWeight === 1 && byVolume <= 1)) return "g";
  return byVolume > 0 ? "ml" : undefined;
}

export interface StoreSummary {
  store: string;
  /** How many things on the list it has a price for. */
  has: number;
  /** For how many of them it is the cheapest. */
  cheapest: number;
}

/** No totals: one store's price is for 250 g and the next one's for 4.5 kg. */
export function summariseStores(prices: RankedOffer[][]): StoreSummary[] {
  const stores = new Map<string, StoreSummary>();
  for (const offers of prices) {
    offers.forEach(({ store }, index) => {
      const summary = stores.get(store) ?? { store, has: 0, cheapest: 0 };
      stores.set(store, {
        store,
        has: summary.has + 1,
        cheapest: summary.cheapest + (index === 0 ? 1 : 0),
      });
    });
  }
  return [...stores.values()].sort(
    (a, b) => b.cheapest - a.cheapest || b.has - a.has || a.store.localeCompare(b.store),
  );
}
