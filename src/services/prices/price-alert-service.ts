import "server-only";
import { cache } from "react";
import { priceCityOf } from "@/constants/price-cities";
import { type ActionResult, failure, failureFrom, LoadError, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import type { RankedOffer } from "@/lib/prices/compare";
import { comparableValue, type PriceDrop, type WatchedOffer } from "@/lib/prices/watch";
import { createClient } from "@/lib/supabase/server";
import type { Household } from "@/services/households/household-service";
import { huntPrice } from "./huntprice";
import { askPrices } from "./price-service";

export interface PriceAlert {
  id: string;
  name: string;
  /** Whether anyone has looked in the household's city yet. */
  isChecked: boolean;
  /** Left out when no store had it. */
  latest?: WatchedOffer;
  drop?: PriceDrop;
}

/** What the household watches. Nothing while store prices are off, because nobody looks then. */
export const listPriceAlerts = cache(async (household: Household): Promise<PriceAlert[]> => {
  const city = priceCityOf(household);
  if (!city) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("price_alerts")
    .select(
      `id, name, city, checked_at, currency_code, store, product, price, pack_quantity, pack_unit,
      is_pack_estimate, value, dropped_from, dropped_on`,
    )
    .eq("household_id", household.id)
    .order("name");
  if (error) throw new LoadError("price alerts", error);
  return data.map((row): PriceAlert => {
    // Another city's price would be wrong here.
    const isChecked = row.checked_at !== null && row.city === city;
    const alert = { id: row.id, name: row.name, isChecked };
    if (!isChecked || !row.store || !row.product || row.price === null || !row.currency_code) return alert;
    return {
      ...alert,
      latest: {
        store: row.store,
        product: row.product,
        price: row.price,
        currencyCode: row.currency_code,
        ...(row.pack_quantity !== null &&
          row.pack_unit && {
            pack: {
              quantity: row.pack_quantity,
              unit: row.pack_unit,
              ...(row.is_pack_estimate && { isEstimate: true as const }),
            },
          }),
      },
      ...(row.dropped_from !== null &&
        row.dropped_on &&
        row.value !== null && {
          drop: { percent: Math.round((1 - row.value / row.dropped_from) * 100), on: row.dropped_on },
        }),
    };
  });
});

export async function addPriceAlert(householdId: string, name: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_price_alert", { p_household_id: householdId, p_name: name });
  return error ? failureFrom("priceAlerts.add", error) : success();
}

export async function removePriceAlert(alertId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_price_alert", { p_alert_id: alertId });
  return error ? failureFrom("priceAlerts.remove", error) : success();
}

/**
 * Looks up whatever is due. The database says what that is, and whether a price has dropped. One
 * that gets no answer stays as it was, and is tried again after an hour.
 */
export async function checkPriceAlerts(
  household: Household,
): Promise<ActionResult<{ checked: number; dropped: number }>> {
  const city = priceCityOf(household);
  if (!city) return failure("not_found");
  const supabase = await createClient();
  const due = await supabase.rpc("start_price_check", { p_household_id: household.id });
  if (due.error) return failureFrom("priceAlerts.start", due.error);

  const { answers } = await askPrices(
    due.data.map(({ alert_name }) => alert_name),
    city,
  );
  const saved = await Promise.all(
    due.data.map(async ({ alert_id, alert_name }) => {
      const offers = answers.get(alert_name);
      if (!offers) return undefined;
      const { data, error } = await supabase.rpc("save_price_check", {
        p_alert_id: alert_id,
        p_city: city,
        ...(offers[0] && { p_offer: toSave(offers[0]) }),
      });
      if (error) logError("priceAlerts.save", error);
      return data ?? undefined;
    }),
  );
  return success({
    checked: saved.filter((hasDropped) => hasDropped !== undefined).length,
    dropped: saved.filter(Boolean).length,
  });
}

function toSave(offer: RankedOffer) {
  const { value, unit } = comparableValue(offer);
  return {
    currency_code: huntPrice.currencyCode,
    store: offer.store.slice(0, 200),
    product: offer.product.slice(0, 500),
    price: offer.price,
    pack_quantity: offer.pack?.quantity ?? null,
    pack_unit: offer.pack?.unit ?? null,
    is_pack_estimate: offer.pack?.isEstimate ?? false,
    value,
    value_unit: unit,
  };
}
