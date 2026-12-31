import { describe, expect, it } from "vitest";
import { describeActivity } from "@/services/activity/describe-activity";

describe("describeActivity", () => {
  it.each([
    ["household.created", {}, "created the household"],
    ["household.updated", { fields: ["name"] }, "changed the household's name"],
    ["household.updated", { fields: ["name", "timezone"] }, "changed the household's name and time zone"],
    ["invitation.created", { role: "administrator" }, "invited someone as an administrator"],
    ["invitation.revoked", { role: "member" }, "cancelled a member invitation"],
    ["member.joined", { role: "viewer" }, "joined as a viewer"],
    ["member.left", {}, "left the household"],
    ["member.removed", { member_name: "Sam" }, "removed Sam"],
    [
      "member.role_changed",
      { member_name: "Sam", from: "viewer", to: "member" },
      "changed Sam from viewer to member",
    ],
  ])("describes %s", (action, details, expected) => {
    expect(describeActivity(action, details)).toBe(expected);
  });

  it("copes with entries it doesn't recognise", () => {
    expect(describeActivity("inventory.added", {})).toBe("made a change");
    expect(describeActivity("member.removed", null)).toBe("made a change");
    expect(describeActivity("toString", {})).toBe("made a change");
  });
});
