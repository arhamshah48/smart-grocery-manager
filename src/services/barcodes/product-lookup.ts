import "server-only";
import type { MeasurementSystem, MeasurementUnit } from "@/constants/units";
import { openFoodFacts } from "./open-food-facts";

/** What an outside catalogue says about a barcode. A starting point for a person, not a fact. */
export interface CatalogueProduct {
  name: string;
  brand?: string;
  /** What is in one package. */
  pack?: { quantity: number; unit: MeasurementUnit };
  /** The `key` of one of the categories every household starts with. */
  categoryKey?: string;
}

/** To use another catalogue, write one of these for it and return it below. */
export interface ProductLookup {
  /** Nothing if the catalogue doesn't have it. Throws if it can't be reached. */
  find(barcode: string, options: LookupOptions): Promise<CatalogueProduct | undefined>;
}

export interface LookupOptions {
  /** Two letters, for the name. */
  language: string;
  /** Which size to use when a package says both. */
  measurementSystem: MeasurementSystem;
}

export function productLookup(): ProductLookup {
  return openFoodFacts;
}
