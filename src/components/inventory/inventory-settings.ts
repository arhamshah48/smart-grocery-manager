import { canChangeGroceries, canSeeMoney } from "@/lib/permissions/roles";
import type { Household } from "@/services/households/household-service";

/** What every row and form needs to know about the household. */
export interface InventorySettings {
  places: { id: string; name: string }[];
  locale: string;
  measurementSystem: "metric" | "imperial";
  currencyCode: string;
  /** Viewers see the groceries without the controls. The database refuses them either way. */
  canChange: boolean;
  /** Decides whether prices are asked for. What there is to see is up to the database. */
  canSeeMoney: boolean;
}

export const inventorySettings = (
  household: Household,
  places: { id: string; name: string }[],
): InventorySettings => ({
  places: places.map(({ id, name }) => ({ id, name })),
  locale: household.locale,
  measurementSystem: household.measurementSystem,
  currencyCode: household.currencyCode,
  canChange: canChangeGroceries(household.role),
  canSeeMoney: canSeeMoney(household),
});
