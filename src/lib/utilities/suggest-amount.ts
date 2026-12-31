import { areUnitsAlike, type MeasurementUnit, multiplyQuantity } from "@/constants/units";

export interface SuggestedAmount {
  /** Empty when only a person can say. */
  quantity: number | "";
  unit: MeasurementUnit;
  /** Taken from last time, because nothing said how much this time. */
  isGuess?: true;
}

/**
 * Fits an amount to how the household measures the product. A receipt or a barcode often says "1"
 * for something counted in litres.
 */
export function suggestAmount(
  { quantity, unit }: { quantity: number; unit: MeasurementUnit },
  product:
    { defaultUnit: MeasurementUnit; lastAmount?: { quantity: number; unit: MeasurementUnit } } | undefined,
): SuggestedAmount {
  if (!product || areUnitsAlike(unit, product.defaultUnit)) return { quantity, unit };
  if (product.defaultUnit === "item") return { quantity: 1, unit: "item" };
  if (unit === "item" && product.lastAmount && Number.isInteger(quantity)) {
    return {
      quantity: multiplyQuantity(product.lastAmount.quantity, quantity),
      unit: product.lastAmount.unit,
      isGuess: true,
    };
  }
  return { quantity: "", unit: product.defaultUnit };
}
