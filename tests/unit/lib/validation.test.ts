import { describe, expect, it } from "vitest";
import { REGIONS } from "@/constants/regions";
import { signUpSchema } from "@/lib/validation/auth";
import { householdSettingsSchema, invitationTokenSchema, inviteSchema } from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";

const settings = {
  name: "  Maple Street ",
  countryCode: "CA",
  timezone: "America/Toronto",
  measurementSystem: "metric",
  weekStartsOn: "1",
};

describe("household settings", () => {
  it("trims the name and reads the weekday from a form value", () => {
    expect(householdSettingsSchema.parse(settings)).toMatchObject({ name: "Maple Street", weekStartsOn: 1 });
  });

  it.each([
    [{ name: "   " }, "name"],
    [{ name: "x".repeat(81) }, "name"],
    [{ timezone: "Europe/Paris" }, "timezone"],
    [{ countryCode: "ZZ" }, "countryCode"],
    [{ measurementSystem: "furlongs" }, "measurementSystem"],
    [{ weekStartsOn: "7" }, "weekStartsOn"],
  ])("refuses %j", (change, field) => {
    const result = parseInput(householdSettingsSchema, { ...settings, ...change });
    expect(result).toMatchObject({ ok: false, fieldErrors: { [field]: expect.any(String) } });
  });

  it("offers only time zones the runtime knows", () => {
    for (const region of REGIONS) {
      for (const { value } of region.timezones) {
        expect(() => new Intl.DateTimeFormat("en", { timeZone: value })).not.toThrow();
      }
      expect(region.timezones.map(({ value }) => value)).toContain(region.defaultTimezone);
    }
  });
});

describe("invitations", () => {
  it("lowercases the address, so it matches the account", () => {
    expect(inviteSchema.parse({ email: " Priya@Example.com ", role: "member" }).email).toBe(
      "priya@example.com",
    );
  });

  it("can't make someone an owner", () => {
    expect(inviteSchema.safeParse({ email: "priya@example.com", role: "owner" }).success).toBe(false);
  });

  it("accepts only tokens in the form we create", () => {
    expect(invitationTokenSchema.safeParse("a1".repeat(32)).success).toBe(true);
    expect(invitationTokenSchema.safeParse("../dashboard").success).toBe(false);
  });
});

describe("sign-up", () => {
  const person = { displayName: "Avery", email: "avery@example.com", password: "correct horse" };

  it("accepts a passphrase", () => {
    expect(signUpSchema.safeParse(person).success).toBe(true);
  });

  it("refuses short passwords, and ones longer than the hash can hold", () => {
    expect(signUpSchema.safeParse({ ...person, password: "ninechars" }).success).toBe(false);
    // 40 characters, but 80 bytes.
    expect(signUpSchema.safeParse({ ...person, password: "é".repeat(40) }).success).toBe(false);
  });
});

describe("parseInput", () => {
  it("survives input that isn't an object", () => {
    expect(parseInput(inviteSchema, null)).toMatchObject({ ok: false, code: "invalid" });
  });
});
