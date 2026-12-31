import { describe, expect, it } from "vitest";
import {
  assignableRoles,
  canDeleteHousehold,
  canManageHousehold,
  canManageRole,
  hasRole,
  invitableRoles,
} from "@/lib/permissions/roles";

describe("household roles", () => {
  it("orders roles from viewer to owner", () => {
    expect(hasRole("administrator", "member")).toBe(true);
    expect(hasRole("member", "member")).toBe(true);
    expect(hasRole("viewer", "member")).toBe(false);
  });

  it("lets owners manage everyone, and administrators only members and viewers", () => {
    expect(assignableRoles("owner")).toEqual(["viewer", "member", "administrator", "owner"]);
    expect(assignableRoles("administrator")).toEqual(["viewer", "member"]);
    expect(assignableRoles("member")).toEqual([]);
    expect(assignableRoles("viewer")).toEqual([]);
    expect(canManageRole("administrator", "administrator")).toBe(false);
    expect(canManageRole("administrator", "owner")).toBe(false);
  });

  it("never offers to invite an owner", () => {
    expect(invitableRoles("owner")).toEqual(["viewer", "member", "administrator"]);
    expect(invitableRoles("administrator")).toEqual(["viewer", "member"]);
  });

  it("keeps settings for administrators and deletion for owners", () => {
    expect(canManageHousehold("administrator")).toBe(true);
    expect(canManageHousehold("member")).toBe(false);
    expect(canDeleteHousehold("owner")).toBe(true);
    expect(canDeleteHousehold("administrator")).toBe(false);
  });
});
