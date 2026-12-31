import { beforeAll, describe, expect, it } from "vitest";
import {
  anonymousClient,
  createHousehold,
  createPerson,
  invite,
  join,
  newEmail,
  type TestPerson,
} from "../support/local-supabase";

const TABLES = ["households", "household_preferences", "household_members", "activity_logs"] as const;

let owner: TestPerson;
let viewer: TestPerson;
let outsider: TestPerson;
let householdId: string;
let ownerMemberId: string;
let invitationId: string;

beforeAll(async () => {
  [owner, viewer, outsider] = await Promise.all([
    createPerson("Olivia Owner"),
    createPerson("Vikram Viewer"),
    createPerson("Otto Outsider"),
  ]);
  householdId = await createHousehold(owner, "Isolated");
  await createHousehold(outsider, "Somewhere else");
  await join(viewer, owner, householdId, "viewer");
  invitationId = (await invite(owner, householdId, newEmail("pending"), "member")).invitation_id;
  const { data } = await owner.client.from("household_members").select("id").eq("user_id", owner.id).single();
  ownerMemberId = data!.id;
});

describe("someone from another household, using this household's real IDs", () => {
  it.each(TABLES)("sees nothing in %s", async (table) => {
    const rowsFor = ({ client }: TestPerson) =>
      table === "households"
        ? client.from(table).select("created_at").eq("id", householdId)
        : client.from(table).select("created_at").eq("household_id", householdId);
    expect((await rowsFor(owner)).data?.length).toBeGreaterThan(0);
    expect(await rowsFor(outsider)).toMatchObject({ error: null, data: [] });
  });

  it("sees no invitations and no names", async () => {
    const invitations = await outsider.client
      .from("household_invitations")
      .select("id")
      .eq("household_id", householdId);
    const profiles = await outsider.client.from("profiles").select("id").in("id", [owner.id, viewer.id]);
    expect(invitations.data).toEqual([]);
    expect(profiles.data).toEqual([]);
  });

  it("can't rename or delete it", async () => {
    await outsider.client.from("households").update({ name: "Taken over" }).eq("id", householdId);
    await outsider.client.from("households").delete().eq("id", householdId);
    const { data } = await owner.client.from("households").select("name").eq("id", householdId).single();
    expect(data?.name).toBe("Isolated");
  });

  it("can't add themselves", async () => {
    const { error } = await outsider.client
      .from("household_members")
      .insert({ household_id: householdId, user_id: outsider.id, role: "owner" } as never);
    expect(error?.code).toBe("42501");
  });

  it("is refused by every household operation", async () => {
    const { client } = outsider;
    const results = await Promise.all([
      client.rpc("create_household_invitation", {
        p_household_id: householdId,
        p_email: newEmail("x"),
        p_role: "member",
      }),
      client.rpc("revoke_household_invitation", { p_invitation_id: invitationId }),
      client.rpc("change_household_member_role", { p_member_id: ownerMemberId, p_role: "viewer" }),
      client.rpc("remove_household_member", { p_member_id: ownerMemberId }),
      client.rpc("update_household_settings", {
        p_household_id: householdId,
        p_name: "Taken over",
        p_country_code: "CA",
        p_currency_code: "CAD",
        p_locale: "en-CA",
        p_timezone: "UTC",
        p_measurement_system: "metric",
        p_week_starts_on: 1,
      }),
    ]);
    for (const { error } of results)
      expect(["forbidden", "not_found", "invitation_not_found"]).toContain(error?.message);
  });
});

describe("a viewer", () => {
  it("reads the household but can't change it", async () => {
    const read = await viewer.client.from("households").select("name").eq("id", householdId).single();
    expect(read.data?.name).toBe("Isolated");

    const write = await viewer.client
      .from("households")
      .update({ name: "Changed" })
      .eq("id", householdId)
      .select("id");
    expect(write.data ?? []).toEqual([]);
  });

  it("can't see who has been invited", async () => {
    const { data } = await viewer.client
      .from("household_invitations")
      .select("id")
      .eq("household_id", householdId);
    expect(data).toEqual([]);
  });
});

describe("invitations", () => {
  it("never reveal the stored token, even to the owner", async () => {
    const { error } = await owner.client.from("household_invitations").select("token_hash" as "id");
    expect(error?.code).toBe("42501");
  });

  it("don't work for a different address", async () => {
    const { token } = await invite(owner, householdId, newEmail("intended"), "administrator");
    const { error } = await outsider.client.rpc("accept_household_invitation", { p_token: token });
    expect(error?.message).toBe("invitation_email_mismatch");
  });
});

describe("someone who isn't signed in", () => {
  it.each([...TABLES, "profiles", "household_invitations"] as const)("is refused by %s", async (table) => {
    const { error } = await anonymousClient().from(table).select("created_at").limit(1);
    expect(error?.code).toBe("42501");
  });

  it("can't call the household operations", async () => {
    const { error } = await anonymousClient().rpc("preview_household_invitation", {
      p_token: "0".repeat(64),
    });
    expect(error?.code).toBe("42501");
  });
});
