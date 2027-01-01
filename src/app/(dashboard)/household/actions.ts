"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/errors";
import {
  householdSettingsSchema,
  idSchema,
  inviteSchema,
  invitationTokenSchema,
  memberRoleSchema,
  moneyVisibilitySchema,
} from "@/lib/validation/households";
import { parseInput } from "@/lib/validation/parse";
import { requireUser } from "@/services/auth/session";
import * as households from "@/services/households/household-service";
import * as invitations from "@/services/households/invitation-service";
import * as members from "@/services/households/member-service";

// Every action takes the IDs it works on from the browser, so none of them trust that the
// caller may use them. The database checks the caller's role each time.

export async function createHouseholdAction(input: unknown): Promise<ActionResult | void> {
  await requireUser();
  const parsed = parseInput(householdSettingsSchema, input);
  if (!parsed.ok) return parsed;
  const result = await households.createHousehold(parsed.data);
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function updateHouseholdAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(householdSettingsSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await households.updateHousehold(id.data, parsed.data));
}

export async function setMoneyVisibilityAction(householdId: unknown, input: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(moneyVisibilitySchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await households.setMoneyVisibility(id.data, parsed.data.moneyMinRole));
}

export async function deleteHouseholdAction(householdId: unknown): Promise<ActionResult | void> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const result = await households.deleteHousehold(id.data);
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function openHouseholdAction(householdId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const result = await households.openHousehold(id.data);
  // Every page shows the open household, so go back to the start rather than swap data in place.
  if (result.ok) redirect("/dashboard");
  return result;
}

export async function inviteAction(
  householdId: unknown,
  input: unknown,
): Promise<ActionResult<{ link: string; isEmailed: boolean }>> {
  const user = await requireUser();
  const id = parseInput(idSchema, householdId);
  if (!id.ok) return id;
  const parsed = parseInput(inviteSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await invitations.createInvitation(user, id.data, parsed.data));
}

export async function revokeInvitationAction(invitationId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, invitationId);
  if (!id.ok) return id;
  return refreshed(await invitations.revokeInvitation(id.data));
}

export async function acceptInvitationAction(token: unknown): Promise<ActionResult | void> {
  await requireUser();
  const parsed = parseInput(invitationTokenSchema, token);
  if (!parsed.ok) return parsed;
  const result = await households.acceptInvitation(parsed.data);
  if (!result.ok) return result;
  redirect("/dashboard");
}

export async function changeMemberRoleAction(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = parseInput(memberRoleSchema, input);
  if (!parsed.ok) return parsed;
  return refreshed(await members.changeMemberRole(parsed.data.memberId, parsed.data.role));
}

export async function removeMemberAction(memberId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = parseInput(idSchema, memberId);
  if (!id.ok) return id;
  return refreshed(await members.removeMember(id.data));
}

export async function leaveHouseholdAction(memberId: unknown): Promise<ActionResult | void> {
  const result = await removeMemberAction(memberId);
  if (!result.ok) return result;
  redirect("/dashboard");
}

/** Shows the change on the page the person is looking at. */
function refreshed<T>(result: ActionResult<T>): ActionResult<T> {
  if (result.ok) refresh();
  return result;
}
