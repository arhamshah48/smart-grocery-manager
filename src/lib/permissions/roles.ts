import type { Database } from "@/types/database";

export type HouseholdRole = Database["public"]["Enums"]["household_role"];

/**
 * From least to most access, in the same order as the `household_role` type in the database.
 * These checks decide what the interface offers. The database decides what is allowed.
 */
const ROLES = ["viewer", "member", "administrator", "owner"] as const satisfies readonly HouseholdRole[];

export const ROLE_LABELS: Record<HouseholdRole, string> = {
  viewer: "Viewer",
  member: "Member",
  administrator: "Administrator",
  owner: "Owner",
};

/** For the middle of a sentence: "a member", "an owner". */
export const ROLE_PHRASES: Record<HouseholdRole, string> = {
  viewer: "a viewer",
  member: "a member",
  administrator: "an administrator",
  owner: "an owner",
};

export const ROLE_DESCRIPTIONS: Record<HouseholdRole, string> = {
  viewer: "Can look, but not change anything",
  member: "Can add and update groceries, lists and plans",
  administrator: "Can also invite people and change household settings",
  owner: "Can do everything, including deleting the household",
};

export function hasRole(role: HouseholdRole, minimum: HouseholdRole): boolean {
  return ROLES.indexOf(role) >= ROLES.indexOf(minimum);
}

export const canChangeGroceries = (role: HouseholdRole) => hasRole(role, "member");
export const canManageHousehold = (role: HouseholdRole) => hasRole(role, "administrator");
export const canDeleteHousehold = (role: HouseholdRole) => role === "owner";

/** Money is prices, purchases, receipts, expenses and the budget. The owners choose who sees it. */
export const canSeeMoney = ({ role, moneyMinRole }: { role: HouseholdRole; moneyMinRole: HouseholdRole }) =>
  hasRole(role, moneyMinRole);
export const MONEY_GROUPS: Record<HouseholdRole, string> = {
  viewer: "Everyone",
  member: "Everyone but viewers",
  administrator: "Owners and administrators",
  owner: "Owners",
};
/** Said next to anything with money in it, so nobody has to guess who reads along. */
export const whoSeesMoney = ({ moneyMinRole }: { moneyMinRole: HouseholdRole }) =>
  `${MONEY_GROUPS[moneyMinRole]} can see these.`;
export const canChooseWhoSeesMoney = (role: HouseholdRole) => role === "owner";

/** Owners manage everyone. Administrators manage members and viewers. */
export function canManageRole(caller: HouseholdRole, target: HouseholdRole): boolean {
  return caller === "owner" || (caller === "administrator" && !hasRole(target, "administrator"));
}

/** Roles the caller can give someone who already belongs. */
export function assignableRoles(caller: HouseholdRole): HouseholdRole[] {
  return ROLES.filter((role) => canManageRole(caller, role));
}

/** Roles the caller can invite someone as. Nobody is invited straight in as an owner. */
export function invitableRoles(caller: HouseholdRole): HouseholdRole[] {
  return assignableRoles(caller).filter((role) => role !== "owner");
}
