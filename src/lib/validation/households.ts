import { z } from "zod";
import { findRegion } from "@/constants/regions";

const householdName = z
  .string()
  .trim()
  .min(1, "Enter a name for the household.")
  .max(80, "Use 80 characters or fewer.");

/** Country, currency and time zone have to belong together, so they are checked as one. */
export const householdSettingsSchema = z
  .object({
    name: householdName,
    countryCode: z.string(),
    timezone: z.string().min(1, "Choose a time zone."),
    measurementSystem: z.enum(["metric", "imperial"]),
    weekStartsOn: z.coerce.number<number | string>().int().min(0).max(6),
  })
  .superRefine((value, context) => {
    const region = findRegion(value.countryCode);
    if (!region) {
      context.addIssue({ code: "custom", path: ["countryCode"], message: "Choose a country from the list." });
    } else if (!region.timezones.some((zone) => zone.value === value.timezone)) {
      context.addIssue({ code: "custom", path: ["timezone"], message: "Choose a time zone from the list." });
    }
  });

export const inviteSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter their email address.")
    .max(254, "That email address is too long.")
    .pipe(z.email("Enter an email address like name@example.com.")),
  role: z.enum(["viewer", "member", "administrator"]),
});

export const memberRoleSchema = z.object({
  memberId: z.uuid(),
  role: z.enum(["viewer", "member", "administrator", "owner"]),
});

export const moneyVisibilitySchema = z.object({
  moneyMinRole: z.enum(["viewer", "member", "administrator", "owner"]),
});

export const idSchema = z.uuid();
export const invitationTokenSchema = z.string().regex(/^[0-9a-f]{64}$/);

export type HouseholdSettings = z.output<typeof householdSettingsSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
