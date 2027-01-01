import { z } from "zod";
import { formatQuantity, MEASUREMENT_UNITS } from "@/constants/units";
import { ROLE_LABELS, ROLE_PHRASES } from "@/lib/permissions/roles";

const role = z.enum(["viewer", "member", "administrator", "owner"]);
const memberName = z.string();

const FIELD_NAMES: Record<string, string> = {
  name: "name",
  country_code: "country",
  currency_code: "currency",
  locale: "language",
  timezone: "time zone",
  measurement_system: "units",
  week_starts_on: "first day of the week",
  urgent_days: "date warnings",
  soon_days: "date warnings",
  money_min_role: "choice of who can see money",
  price_city: "city for store prices",
};

/** "0.5 L of Milk" */
function someOf(details: unknown, locale: string): string {
  const { quantity, unit, product_name } = z
    .object({ quantity: z.number(), unit: z.enum(MEASUREMENT_UNITS), product_name: z.string() })
    .parse(details);
  return `${formatQuantity(quantity, unit, locale)} of ${product_name}`;
}
const place = (details: unknown) => z.object({ location_name: z.string() }).parse(details).location_name;
const product = (details: unknown) => z.object({ product_name: z.string() }).parse(details).product_name;
const entry = (details: unknown) => z.object({ name: z.string() }).parse(details).name;
const renamed = (details: unknown) => {
  const { from, to } = z.object({ from: z.string(), to: z.string() }).parse(details);
  return `renamed ${from} to ${to}`;
};

const items = (count: number) => (count === 1 ? "1 item" : `${count} items`);
/** " from Maple Market", or nothing when nobody said where. */
const fromStore = (details: unknown) => {
  const { store_name } = z.object({ store_name: z.string().optional() }).parse(details);
  return store_name ? ` from ${store_name}` : "";
};

const list = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * Each action, written to follow the person's name: "Priya joined as a member".
 * Details are parsed rather than trusted, because older entries may have a different shape.
 */
const DESCRIPTIONS: Record<string, (details: unknown, locale: string) => string> = {
  "household.created": () => "created the household",
  "household.updated": (details) => {
    const { fields } = z.object({ fields: z.array(z.string()) }).parse(details);
    return `changed the household's ${list.format(new Set(fields.map((field) => FIELD_NAMES[field] ?? "settings")))}`;
  },
  "food_rules.changed": () => "changed what the household eats",
  "meals.planned": () => "changed the meal plan",
  "meal.cooked": (details) => `cooked ${entry(details)}`,
  "meal.uncooked": (details) => `took back that ${entry(details)} was cooked`,
  "recipe.saved": (details) => `kept the recipe ${entry(details)}`,
  "recipe.deleted": (details) => `deleted the recipe ${entry(details)}`,
  "invitation.created": (details) =>
    `invited someone as ${ROLE_PHRASES[z.object({ role }).parse(details).role]}`,
  "invitation.revoked": (details) =>
    `cancelled ${ROLE_PHRASES[z.object({ role }).parse(details).role]} invitation`,
  "member.joined": (details) => `joined as ${ROLE_PHRASES[z.object({ role }).parse(details).role]}`,
  "member.left": () => "left the household",
  "member.removed": (details) =>
    `removed ${z.object({ member_name: memberName }).parse(details).member_name}`,
  "member.role_changed": (details) => {
    const { member_name, from, to } = z
      .object({ member_name: memberName, from: role, to: role })
      .parse(details);
    return `changed ${member_name} from ${ROLE_LABELS[from].toLowerCase()} to ${ROLE_LABELS[to].toLowerCase()}`;
  },

  "inventory.added": (details, locale) => `added ${someOf(details, locale)} to ${place(details)}`,
  "inventory.used": (details, locale) => `used ${someOf(details, locale)}`,
  "inventory.discarded": (details, locale) => `threw out ${someOf(details, locale)}`,
  "inventory.moved": (details, locale) => `moved ${someOf(details, locale)} to ${place(details)}`,
  "inventory.corrected": (details, locale) => `corrected the amount: ${someOf(details, locale)}`,
  "inventory.removed": (details) => `removed ${product(details)}, added by mistake`,
  "inventory.undone": (details) => `undid the last change to ${product(details)}`,
  "inventory.edited": (details) => `edited the details of ${product(details)}`,
  "product.updated": (details) => `edited ${product(details)}`,
  "product.removed": (details) => `took ${product(details)} off the list`,
  "receipt.saved": (details) => {
    const { store_name, item_count } = z
      .object({ store_name: z.string().optional(), item_count: z.number() })
      .parse(details);
    return `added ${items(item_count)} from a receipt${store_name ? `, ${store_name}` : ""}`;
  },
  "shopping.updated": (details) =>
    `updated the shopping list ${z.object({ list_name: z.string() }).parse(details).list_name}`,
  "shopping.finished": (details) => {
    const { list_name, item_count } = z
      .object({ list_name: z.string(), item_count: z.number() })
      .parse(details);
    return `bought ${items(item_count)} from the shopping list ${list_name}`;
  },
  "shopping.list_added": (details) => `started a shopping list, ${entry(details)}`,
  "shopping.list_renamed": renamed,
  "shopping.list_removed": (details) => `removed the shopping list ${entry(details)}`,
  // Only people who can see money get these, and even they get no amounts here.
  "purchase.recorded": (details) => `recorded a purchase${fromStore(details)}`,
  "purchase.updated": (details) => `corrected a purchase${fromStore(details)}`,
  "purchase.removed": (details) => `deleted a purchase${fromStore(details)}`,
  "budget.changed": () => "changed the monthly budget",
  "category.added": (details) => `added the category ${entry(details)}`,
  "category.renamed": renamed,
  "category.removed": (details) => `removed the category ${entry(details)}`,
  "location.added": (details) => `added a place, ${entry(details)}`,
  "location.renamed": renamed,
  "location.removed": (details) => `removed a place, ${entry(details)}`,
};

export function describeActivity(action: string, details: unknown, locale: string): string {
  const describe = Object.hasOwn(DESCRIPTIONS, action) ? DESCRIPTIONS[action] : undefined;
  try {
    return describe?.(details, locale) ?? "made a change";
  } catch {
    return "made a change";
  }
}
