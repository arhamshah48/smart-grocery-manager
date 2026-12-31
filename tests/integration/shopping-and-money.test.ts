import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  addGroceries,
  anonymousClient,
  createHousehold,
  createPerson,
  dateIn,
  join,
  type TestPerson,
} from "../support/local-supabase";

let owner: TestPerson;
let member: TestPerson;
let viewer: TestPerson;
let outsider: TestPerson;
let householdId: string;
let listId: string;

beforeAll(async () => {
  [owner, member, viewer, outsider] = await Promise.all([
    createPerson("Shop Owner"),
    createPerson("Shop Member"),
    createPerson("Shop Viewer"),
    createPerson("Shop Outsider"),
  ]);
  householdId = await createHousehold(owner, "Shopping");
  await createHousehold(outsider, "Elsewhere");
  await join(member, owner, householdId, "member");
  await join(viewer, owner, householdId, "viewer");
  const lists = await owner.client
    .from("shopping_lists")
    .select("id")
    .eq("household_id", householdId)
    .single();
  if (lists.error) throw lists.error;
  listId = lists.data.id;
});

async function addItem(person: TestPerson, name: string) {
  const id = randomUUID();
  const { error } = await person.client.rpc("add_shopping_items", {
    p_list_id: listId,
    p_items: [{ id, name }],
  });
  return { id, error };
}

const record = (person: TestPerson, total: number, storeName = "Corner Shop") =>
  person.client.rpc("record_purchase", {
    p_household_id: householdId,
    p_request_id: randomUUID(),
    p_purchased_on: dateIn(0),
    p_total: total,
    p_store_name: storeName,
    p_items: [{ name: "Bread", line_total: total }],
  });

const MONEY = [
  "purchases",
  "purchase_items",
  "budgets",
  "inventory_batch_prices",
  "expenses",
  "monthly_spending",
] as const;
type MoneyTable = "purchases";

/** The tables and views all have a household. The cast keeps one query for all of them. */
const rowsOf = ({ client }: TestPerson, table: (typeof MONEY)[number]) =>
  client
    .from(table as MoneyTable)
    .select("*")
    .eq("household_id", householdId);

describe("shopping lists", () => {
  it("are shared: one person writes, another ticks off, a viewer reads", async () => {
    const { id, error } = await addItem(owner, "Lemons");
    expect(error).toBeNull();
    const ticked = await member.client.rpc("set_shopping_item_bought", { p_item_id: id, p_is_bought: true });
    expect(ticked.error).toBeNull();
    const seen = await viewer.client
      .from("shopping_items")
      .select("name, purchased_at")
      .eq("id", id)
      .single();
    expect(seen.data).toMatchObject({ name: "Lemons", purchased_at: expect.any(String) });
  });

  it("can't be changed by a viewer, not even past the app", async () => {
    const { id } = await addItem(owner, "Limes");
    expect((await addItem(viewer, "Cake")).error).not.toBeNull();
    const { error } = await viewer.client.rpc("remove_shopping_item", { p_item_id: id });
    expect(error).not.toBeNull();
    // Nor by anyone directly: every change goes through the functions.
    await owner.client.from("shopping_items").update({ name: "Changed" }).eq("id", id);
    const after = await owner.client.from("shopping_items").select("name").eq("id", id).single();
    expect(after.data?.name).toBe("Limes");
  });

  it("don't exist for anyone outside the household", async () => {
    const { id } = await addItem(owner, "Secret sauce");
    for (const client of [outsider.client, anonymousClient()]) {
      expect((await client.from("shopping_items").select("id").eq("id", id)).data ?? []).toEqual([]);
      expect((await client.from("shopping_lists").select("id").eq("id", listId)).data ?? []).toEqual([]);
      const change = await client.rpc("set_shopping_item_bought", { p_item_id: id, p_is_bought: true });
      expect(change.error).not.toBeNull();
    }
    expect((await addItem(outsider, "Spam")).error).not.toBeNull();
  });

  it("puts the same basket away once, even when two people press the button", async () => {
    const { productId, locationId } = await addGroceries(owner, householdId, "Butter", { quantity: 1 });
    const { id } = await addItem(owner, "Butter");
    await owner.client.rpc("set_shopping_item_bought", { p_item_id: id, p_is_bought: true });
    const putAway = (person: TestPerson) =>
      person.client.rpc("finish_shopping", {
        p_list_id: listId,
        p_request_id: randomUUID(),
        p_purchased_on: dateIn(0),
        p_items: [
          {
            item_id: id,
            action: "add",
            name: "Butter",
            quantity: 2,
            unit: "item",
            location_id: locationId,
            date_type: "none",
          },
        ],
      });
    const results = await Promise.all([putAway(owner), putAway(member)]);
    expect(results.filter(({ error }) => error === null)).toHaveLength(1);
    const batches = await owner.client.from("inventory_batches").select("id").eq("product_id", productId);
    expect(batches.data).toHaveLength(2);
  });
});

describe("money", () => {
  it("is counted from purchases, and not from what is eaten", async () => {
    const { batchId } = await addGroceries(owner, householdId, "Cheese");
    expect((await record(member, 12.35)).error).toBeNull();
    const total = async () => {
      const { data } = await owner.client
        .from("monthly_spending")
        .select("amount")
        .eq("household_id", householdId)
        .single();
      return data?.amount;
    };
    const before = await total();
    const eaten = await owner.client.rpc("consume_inventory_batch", {
      p_batch_id: batchId,
      p_request_id: randomUUID(),
      p_quantity: 1,
      p_unit: "item",
    });
    expect(eaten.error).toBeNull();
    expect(await total()).toBe(before);
  });

  it("can't be written by a viewer or an outsider, nor read by an outsider", async () => {
    expect((await record(viewer, 1)).error).not.toBeNull();
    expect((await record(outsider, 1)).error).not.toBeNull();
    for (const table of MONEY) {
      const { data } = await rowsOf(outsider, table);
      expect(data ?? [], table).toEqual([]);
    }
  });

  it("leaves the budget to administrators", async () => {
    const set = (person: TestPerson) =>
      person.client.rpc("set_budget", { p_household_id: householdId, p_amount: 400 });
    expect((await set(member)).error).not.toBeNull();
    expect((await set(owner)).error).toBeNull();
  });

  it("disappears for members once an owner says so, prices included", async () => {
    const { locationId } = await addGroceries(owner, householdId, "Saffron");
    await owner.client.rpc("add_inventory_batch", {
      p_household_id: householdId,
      p_request_id: randomUUID(),
      p_product_name: "Truffle",
      p_location_id: locationId,
      p_quantity: 1,
      p_unit: "item",
      p_price: 99,
    });
    const hide = (person: TestPerson) =>
      person.client.rpc("set_money_visibility", {
        p_household_id: householdId,
        p_minimum_role: "administrator",
      });
    expect((await hide(member)).error).not.toBeNull();
    expect((await hide(owner)).error).toBeNull();

    for (const table of MONEY) {
      const hidden = await rowsOf(member, table);
      expect(hidden.data ?? [], table).toEqual([]);
      const shown = await rowsOf(owner, table);
      expect(shown.data?.length, table).toBeGreaterThan(0);
    }
    expect((await record(member, 5)).error).not.toBeNull();
    // The groceries stay visible. What they cost doesn't.
    const groceries = await member.client
      .from("inventory_batches")
      .select("id")
      .eq("household_id", householdId);
    expect(groceries.data?.length).toBeGreaterThan(0);
    const everything = await member.client
      .from("inventory_batches")
      .select("*")
      .eq("household_id", householdId);
    expect(JSON.stringify(everything.data ?? [])).not.toMatch(/"price":\s*\d/);
  });
});
