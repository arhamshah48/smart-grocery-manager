import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  addGroceries,
  anonymousClient,
  type Client,
  createHousehold,
  createPerson,
  join,
  type TestPerson,
} from "../support/local-supabase";

const SOURCES = [
  "product_categories",
  "storage_locations",
  "products",
  "inventory_batches",
  "inventory_movements",
  "inventory_items",
  "product_stock",
] as const;

let owner: TestPerson;
let member: TestPerson;
let viewer: TestPerson;
let outsider: TestPerson;
let householdId: string;
let outsidersHouseholdId: string;

beforeAll(async () => {
  [owner, member, viewer, outsider] = await Promise.all([
    createPerson("Ines Owner"),
    createPerson("Milo Member"),
    createPerson("Vera Viewer"),
    createPerson("Oscar Outsider"),
  ]);
  [householdId, outsidersHouseholdId] = await Promise.all([
    createHousehold(owner, "Stocked"),
    createHousehold(outsider, "Elsewhere"),
  ]);
  await join(member, owner, householdId, "member");
  await join(viewer, owner, householdId, "viewer");
});

/** Every source has these columns. One name stands in for all of them, so the types stay readable. */
const from = ({ client }: { client: Client }, source: (typeof SOURCES)[number]) =>
  client.from(source as "products").select("household_id");

const consume = ({ client }: TestPerson, batchId: string, quantity: number, requestId = randomUUID()) =>
  client.rpc("consume_inventory_batch", {
    p_batch_id: batchId,
    p_request_id: requestId,
    p_quantity: quantity,
    p_unit: "item",
  });

async function quantityLeft(batchId: string) {
  const { data } = await owner.client.from("inventory_batches").select("quantity").eq("id", batchId).single();
  return data?.quantity;
}

async function movementsOf(batchId: string) {
  const { data } = await owner.client.from("inventory_movements").select("id, kind").eq("batch_id", batchId);
  return data ?? [];
}

describe("someone from another household", () => {
  it.each(SOURCES)("sees nothing in %s, even when asking for it by ID", async (source) => {
    await addGroceries(owner, householdId, `Private ${source}`);
    const mine = await from(owner, source).eq("household_id", householdId);
    expect(mine.data?.length).toBeGreaterThan(0);
    const theirs = await from(outsider, source).eq("household_id", householdId);
    expect(theirs).toMatchObject({ error: null, data: [] });
  });

  it("can't change groceries by sending their ID", async () => {
    const { batchId, productId, locationId, movementId } = await addGroceries(owner, householdId, "Guarded");
    const ids = { p_batch_id: batchId, p_request_id: randomUUID() };
    const amount = { p_quantity: 1, p_unit: "item" as const };
    const { client } = outsider;
    const results = await Promise.all([
      client.rpc("consume_inventory_batch", { ...ids, ...amount }),
      client.rpc("discard_inventory_batch", { ...ids, ...amount, p_reason: "spoiled" }),
      client.rpc("adjust_inventory_batch", { ...ids, ...amount }),
      client.rpc("transfer_inventory_batch", { ...ids, ...amount, p_location_id: locationId }),
      client.rpc("remove_inventory_batch", ids),
      client.rpc("undo_inventory_movement", { p_movement_id: movementId, p_request_id: randomUUID() }),
      client.rpc("update_inventory_batch", { p_batch_id: batchId, p_date_type: "none" }),
      client.rpc("remove_product", { p_product_id: productId }),
      client.rpc("remove_storage_location", { p_location_id: locationId }),
    ]);
    for (const { error } of results) expect(["forbidden", "not_found"]).toContain(error?.message);
    expect(await quantityLeft(batchId)).toBe(6);
  });

  it("can't put groceries on their own shelf in someone else's household, or the other way round", async () => {
    const { locationId } = await addGroceries(owner, householdId, "Shelf");
    const base = { p_request_id: randomUUID(), p_product_name: "Smuggled", p_quantity: 1 };
    const [intoTheirs, ontoTheirShelf] = await Promise.all([
      outsider.client.rpc("add_inventory_batch", {
        ...base,
        p_unit: "item",
        p_household_id: householdId,
        p_location_id: locationId,
      }),
      outsider.client.rpc("add_inventory_batch", {
        ...base,
        p_request_id: randomUUID(),
        p_unit: "item",
        p_household_id: outsidersHouseholdId,
        p_location_id: locationId,
      }),
    ]);
    // Not "forbidden", which would confirm that the household exists.
    expect(intoTheirs.error?.message).toBe("not_found");
    expect(ontoTheirShelf.error?.message).toBe("location_not_found");
  });
});

describe("a viewer", () => {
  it("reads the groceries but can't change them", async () => {
    const { batchId } = await addGroceries(owner, householdId, "Look only");
    const read = await viewer.client.from("inventory_items").select("quantity").eq("id", batchId).single();
    expect(read.data?.quantity).toBe(6);
    expect((await consume(viewer, batchId, 1)).error?.message).toBe("forbidden");
    expect(await quantityLeft(batchId)).toBe(6);
  });
});

describe("amounts", () => {
  it("can't be written directly, not even by the owner", async () => {
    const { batchId, productId, locationId } = await addGroceries(owner, householdId, "Direct");
    const { client } = owner;
    const results = await Promise.all([
      client.from("inventory_batches").update({ quantity: 99 }).eq("id", batchId).select("id"),
      client.from("inventory_batches").delete().eq("id", batchId).select("id"),
      client.from("inventory_movements").delete().eq("batch_id", batchId).select("id"),
      client
        .from("inventory_batches")
        .insert({
          household_id: householdId,
          product_id: productId,
          location_id: locationId,
          quantity: 1,
          unit: "item",
        } as never)
        .select("id"),
    ]);
    for (const { error } of results) expect(error?.code).toBe("42501");
    expect(await quantityLeft(batchId)).toBe(6);
  });

  it("only let one person use the last of something", async () => {
    // Several rounds, because one could pass by luck.
    for (let round = 0; round < 5; round++) {
      const { batchId } = await addGroceries(owner, householdId, `Last one ${round}`);
      const attempts = await Promise.all([
        consume(owner, batchId, 6),
        consume(member, batchId, 6),
        consume(owner, batchId, 6),
        consume(member, batchId, 6),
      ]);
      const errors = attempts.map(({ error }) => error?.message);
      expect(errors.filter((message) => !message)).toHaveLength(1);
      expect(errors.filter((message) => message === "not_enough")).toHaveLength(3);
      expect(await quantityLeft(batchId)).toBe(0);
      expect(await movementsOf(batchId)).toHaveLength(2);
    }
  });

  it("add up when several people use some at once", async () => {
    const { batchId } = await addGroceries(owner, householdId, "Shared");
    const attempts = await Promise.all(
      [owner, member, owner, member].map((person) => consume(person, batchId, 1)),
    );
    for (const { error } of attempts) expect(error).toBeNull();
    expect(await quantityLeft(batchId)).toBe(2);
    expect(await movementsOf(batchId)).toHaveLength(5);
  });

  it("change once when the same request arrives more than once", async () => {
    const { batchId } = await addGroceries(owner, householdId, "Double tap");
    const requestId = randomUUID();
    const attempts = await Promise.all([1, 2, 3].map(() => consume(owner, batchId, 2, requestId)));
    expect(new Set(attempts.map(({ data }) => data)).size).toBe(1);
    expect(attempts[0]?.error).toBeNull();
    expect(await quantityLeft(batchId)).toBe(4);
    expect(await movementsOf(batchId)).toHaveLength(2);
  });
});

describe("someone who isn't signed in", () => {
  it.each(SOURCES)("is refused by %s", async (source) => {
    const { error } = await from({ client: anonymousClient() }, source).limit(1);
    expect(error?.code).toBe("42501");
  });

  it("can't change anything", async () => {
    const { batchId } = await addGroceries(owner, householdId, "Closed");
    const { error } = await anonymousClient().rpc("remove_inventory_batch", {
      p_batch_id: batchId,
      p_request_id: randomUUID(),
    });
    expect(error?.code).toBe("42501");
  });
});
