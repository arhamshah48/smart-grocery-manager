import type { Offer } from "@/lib/prices/compare";

export interface StorePriceSource {
  currencyCode: string;
  /** What one thing costs in the stores of a city. Throws when the service can't say. */
  find(item: string, city: string): Promise<{ offers: Offer[]; updatedOn?: string }>;
}
