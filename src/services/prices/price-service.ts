import "server-only";
import { priceCityOf } from "@/constants/price-cities";
import { type ActionResult, failure, failureFrom, success } from "@/lib/errors";
import { logError } from "@/lib/logger";
import { type RankedOffer, rankOffers } from "@/lib/prices/compare";
import { createClient } from "@/lib/supabase/server";
import type { Household } from "@/services/households/household-service";
import { listShoppingItems } from "@/services/shopping/shopping-service";
import { huntPrice } from "./huntprice";

export interface ListPrices {
  currencyCode: string;
  updatedOn?: string;
  /** By the item's ID. Empty when no store has it. Left out when there was no answer. */
  prices: Record<string, RankedOffer[]>;
}

/** A longer list is rare, and a free service shouldn't be asked for hundreds of prices at once. */
const MOST_ITEMS = 60;
const AT_ONCE = 5;
const LONGEST_MS = 25_000;
/** After this many without an answer in between, it is down. */
const GIVE_UP_AFTER = 3;

/** What the things on a list cost in the stores of the household's city. Only their names are sent. */
export async function findListPrices(
  household: Household,
  listId: string,
): Promise<ActionResult<ListPrices>> {
  const city = priceCityOf(household);
  if (!city) return failure("not_found");
  const supabase = await createClient();
  const { error } = await supabase.rpc("count_price_lookup", { p_household_id: household.id });
  if (error) return failureFrom("prices.count", error);

  const items = (await listShoppingItems(household.id, listId))
    .sort((a, b) => Number(Boolean(a.boughtAt)) - Number(Boolean(b.boughtAt)))
    .slice(0, MOST_ITEMS);
  const { answers, updatedOn } = await askPrices(
    items.map(({ name }) => name),
    city,
  );
  if (answers.size === 0 && items.length > 0) return failure("unavailable");
  return success({
    currencyCode: huntPrice.currencyCode,
    updatedOn,
    prices: Object.fromEntries(
      items.flatMap(({ id, name }) => {
        const offers = answers.get(name);
        return offers ? [[id, offers]] : [];
      }),
    ),
  });
}

/**
 * Asks about several things at once, and stops when the service is down or too slow. The answers
 * are by the names as given, and a thing nobody answered for is left out.
 */
export async function askPrices(
  names: string[],
  city: string,
): Promise<{ answers: Map<string, RankedOffer[]>; updatedOn?: string }> {
  const queue = [...new Set(names.map(nameToAsk))];
  const found = new Map<string, RankedOffer[]>();
  const deadline = Date.now() + LONGEST_MS;
  let updatedOn: string | undefined;
  let failures = 0;

  const work = async () => {
    while (queue.length > 0 && failures < GIVE_UP_AFTER && Date.now() < deadline) {
      const name = queue.shift()!;
      try {
        const answer = await huntPrice.find(name, city);
        found.set(name, rankOffers(answer.offers));
        updatedOn ??= answer.updatedOn;
        failures = 0;
      } catch (cause) {
        failures += 1;
        logError("prices.find", cause);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const answers = new Map(
    names.flatMap((name) => {
      const offers = found.get(nameToAsk(name));
      return offers ? [[name, offers] as const] : [];
    }),
  );
  return { answers, updatedOn };
}

/** One spelling for each thing, so the same question is asked once for everybody. */
const nameToAsk = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export async function setPriceCity(householdId: string, city: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("household_preferences")
    .update({ price_city: city })
    .eq("household_id", householdId)
    .select("household_id")
    .single();
  return error ? failureFrom("households.priceCity", error) : success();
}
