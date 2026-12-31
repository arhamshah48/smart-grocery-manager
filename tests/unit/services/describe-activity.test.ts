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
    ["household.updated", { fields: ["soon_days", "urgent_days"] }, "changed the household's date warnings"],
    [
      "inventory.added",
      { product_name: "Milk", quantity: 2, unit: "l", location_name: "Refrigerator" },
      "added 2\u00a0L of Milk to Refrigerator",
    ],
    ["inventory.used", { product_name: "Eggs", quantity: 1, unit: "item" }, "used 1\u00a0item of Eggs"],
    ["inventory.undone", { product_name: "Eggs", kind: "consumed" }, "undid the last change to Eggs"],
    [
      "shopping.finished",
      { list_name: "Groceries", item_count: 2 },
      "bought 2 items from the shopping list Groceries",
    ],
    ["shopping.updated", { list_name: "Groceries" }, "updated the shopping list Groceries"],
    ["budget.changed", {}, "changed the monthly budget"],
    ["location.renamed", { from: "Other", to: "Garage" }, "renamed Other to Garage"],
  ])("describes %s", (action, details, expected) => {
    expect(describeActivity(action, details, "en-CA")).toBe(expected);
  });

  it("copes with entries it doesn't recognise", () => {
    expect(describeActivity("inventory.added", {}, "en-CA")).toBe("made a change");
    expect(describeActivity("member.removed", null, "en-CA")).toBe("made a change");
    expect(describeActivity("toString", {}, "en-CA")).toBe("made a change");
  });
});
