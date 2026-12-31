import { z } from "zod";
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
};

const list = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * Each action, written to follow the person's name: "Priya joined as a member".
 * Details are parsed rather than trusted, because older entries may have a different shape.
 */
const DESCRIPTIONS: Record<string, (details: unknown) => string> = {
  "household.created": () => "created the household",
  "household.updated": (details) => {
    const { fields } = z.object({ fields: z.array(z.string()) }).parse(details);
    return `changed the household's ${list.format(fields.map((field) => FIELD_NAMES[field] ?? "settings"))}`;
  },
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
};

export function describeActivity(action: string, details: unknown): string {
  const describe = Object.hasOwn(DESCRIPTIONS, action) ? DESCRIPTIONS[action] : undefined;
  try {
    return describe?.(details) ?? "made a change";
  } catch {
    return "made a change";
  }
}
