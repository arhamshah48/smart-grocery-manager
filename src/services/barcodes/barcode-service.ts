import "server-only";
import type { MeasurementSystem, MeasurementUnit } from "@/constants/units";
import { type ActionResult, failureFrom, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { productLookup } from "./product-lookup";

/** What to put in the form after scanning something. Someone always checks it first. */
export type BarcodeAnswer = { barcode: string } & (
  | { from: "household" | "open_food_facts"; details: BarcodeDetails }
  /** Nobody has it, so it gets filled in by hand once and remembered. */
  | { from: "nowhere" }
  /** The outside catalogue didn't answer. Adding by hand still works. */
  | { from: "unreachable" }
);

export interface BarcodeDetails {
  name: string;
  brand?: string;
  pack?: { quantity: number; unit: MeasurementUnit };
  categoryId?: string;
  categoryKey?: string;
}

/** Looks in the household's own list first, then in the outside catalogue. */
export async function lookUpBarcode(
  household: { id: string; locale: string; measurementSystem: MeasurementSystem },
  barcode: string,
): Promise<ActionResult<BarcodeAnswer>> {
  const supabase = await createClient();
  // Also checks the role and counts the lookup, so nobody can use the app to flood the catalogue.
  const { data, error } = await supabase
    .rpc("find_barcode", { p_household_id: household.id, p_barcode: barcode })
    .maybeSingle();
  if (error) return failureFrom("barcodes.find", error);
  if (data) {
    return success<BarcodeAnswer>({
      barcode,
      from: "household",
      details: {
        name: data.product_name,
        brand: data.brand ?? undefined,
        pack: { quantity: data.pack_quantity, unit: data.pack_unit },
        categoryId: data.category_id,
      },
    });
  }

  try {
    const details = await productLookup().find(barcode, {
      language: household.locale.split("-")[0] ?? "en",
      measurementSystem: household.measurementSystem,
    });
    return success<BarcodeAnswer>(
      details ? { barcode, from: "open_food_facts", details } : { barcode, from: "nowhere" },
    );
  } catch (lookupError) {
    logError("barcodes.catalogue", lookupError);
    return success<BarcodeAnswer>({ barcode, from: "unreachable" });
  }
}
