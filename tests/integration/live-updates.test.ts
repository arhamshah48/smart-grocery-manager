import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addGroceries,
  createHousehold,
  createPerson,
  dateIn,
  join,
  type TestPerson,
} from "../support/local-supabase";

/** Opens a topic as this person, and says whether the live service let them in. */
async function listen({ client }: TestPerson, topic: string) {
  const heard: unknown[] = [];
  await client.realtime.setAuth();
  const channel = client.channel(topic, { config: { private: true } });
  channel.on("broadcast", { event: "changed" }, ({ payload }) => heard.push(payload));
  const isIn = await new Promise<boolean>((resolve) => {
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") resolve(true);
      else if (status !== "CLOSED") resolve(false);
    });
  });
  return { heard, isIn, channel };
}
const areas = (heard: unknown[]) => heard.map((payload) => (payload as { area: string }).area);

describe("live updates", () => {
  let owner: TestPerson;
  let viewer: TestPerson;
  let stranger: TestPerson;
  let householdId: string;

  beforeAll(async () => {
    [owner, viewer, stranger] = await Promise.all([
      createPerson("Live Owner"),
      createPerson("Live Viewer"),
      createPerson("Live Stranger"),
    ]);
    householdId = await createHousehold(owner, "Live household");
    await join(viewer, owner, householdId, "viewer");
    const { error } = await owner.client.rpc("set_money_visibility", {
      p_household_id: householdId,
      p_minimum_role: "administrator",
    });
    if (error) throw error;
  });
  afterAll(async () => {
    await Promise.all([owner, viewer, stranger].map(({ client }) => client.removeAllChannels()));
  });

  it("tell members which part changed and nothing else, and keep money to those who may see it", async () => {
    const topic = `household:${householdId}`;
    const [all, money, outside, hidden] = await Promise.all([
      listen(viewer, topic),
      listen(owner, `${topic}:money`),
      listen(stranger, topic),
      listen(viewer, `${topic}:money`),
    ]);
    expect([all.isIn, money.isIn]).toEqual([true, true]);
    expect([outside.isIn, hidden.isIn]).toEqual([false, false]);

    await addGroceries(owner, householdId, "Secret chocolate");
    const { error } = await owner.client.rpc("record_purchase", {
      p_household_id: householdId,
      p_request_id: randomUUID(),
      p_purchased_on: dateIn(0),
      p_total: 42.5,
      p_store_name: "Secret store",
    });
    expect(error).toBeNull();
    await expect.poll(() => areas(all.heard)).toContain("inventory");
    await expect.poll(() => areas(money.heard)).toContain("money");
    expect(areas(all.heard)).not.toContain("money");
    // The ID is the message's own. Nothing says what was added, by whom, or what it cost.
    for (const payload of [...all.heard, ...money.heard]) {
      expect(Object.keys(payload as object).sort()).toEqual(["area", "id"]);
    }
    expect([outside.heard, hidden.heard]).toEqual([[], []]);
  });

  it("can't be faked by a member", async () => {
    const other = await listen(owner, `household:${householdId}`);
    const mine = await listen(stranger, `household:${randomUUID()}`);
    expect(mine.isIn).toBe(false);
    const forger = viewer.client.getChannels().find(({ topic }) => topic.endsWith(householdId));
    await forger?.send({ type: "broadcast", event: "changed", payload: { area: "forged" } });
    await addGroceries(owner, householdId, "Bread");
    await expect.poll(() => areas(other.heard)).toContain("inventory");
    expect(areas(other.heard)).not.toContain("forged");
  });
});
