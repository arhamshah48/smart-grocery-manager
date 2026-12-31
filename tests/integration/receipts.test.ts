import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  anonymousClient,
  type Client,
  createHousehold,
  createPerson,
  join,
  type TestPerson,
} from "../support/local-supabase";

const PHOTO = readFileSync("tests/fixtures/receipt-photo.jpg");

let owner: TestPerson;
let member: TestPerson;
let viewer: TestPerson;
let outsider: TestPerson;
let householdId: string;

beforeAll(async () => {
  [owner, member, viewer, outsider] = await Promise.all([
    createPerson("Rosa Owner"),
    createPerson("Remy Member"),
    createPerson("Rae Viewer"),
    createPerson("Rolf Outsider"),
  ]);
  householdId = await createHousehold(owner, "Receipts");
  await createHousehold(outsider, "Elsewhere");
  await join(member, owner, householdId, "member");
  await join(viewer, owner, householdId, "viewer");
});

const files = ({ client }: { client: Client }) => client.storage.from("receipts");
const newHash = () => randomBytes(32).toString("hex");

async function addReceipt(person: TestPerson, { hash = newHash(), household = householdId } = {}) {
  const { data, error } = await person.client.rpc("add_receipt", {
    p_household_id: household,
    p_content_hash: hash,
    p_file_type: "image/jpeg",
    p_file_size: PHOTO.byteLength,
  });
  if (error) throw error;
  return { id: data.id, path: data.file_path! };
}

const upload = (person: { client: Client }, path: string, contentType = "image/jpeg") =>
  files(person).upload(path, PHOTO, { contentType });

/** A receipt with one line that has been read and is ready to check. */
async function readyReceipt(person: TestPerson) {
  const { id } = await addReceipt(person);
  const reading = await person.client.rpc("start_receipt_reading", { p_receipt_id: id });
  if (reading.error) throw reading.error;
  const saved = await person.client.rpc("save_receipt_reading", {
    p_receipt_id: id,
    p_reading_id: reading.data,
    p_items: [
      {
        raw_text: "RICE 4.00",
        name: "Rice",
        quantity: 1,
        unit: "item",
        line_total: 4,
        is_uncertain: false,
        is_charge: false,
      },
    ],
  });
  if (saved.error) throw saved.error;
  const line = await person.client.from("receipt_items").select("id").eq("receipt_id", id).single();
  if (line.error) throw line.error;
  return { id, lineId: line.data.id };
}

async function confirm(person: TestPerson, receipt: { id: string; lineId: string }, total: number) {
  const place = await person.client
    .from("storage_locations")
    .select("id")
    .eq("household_id", householdId)
    .eq("name", "Pantry")
    .single();
  return person.client.rpc("confirm_receipt", {
    p_receipt_id: receipt.id,
    p_purchased_on: "2026-12-28",
    p_total: total,
    p_items: [
      {
        action: "add",
        item_id: receipt.lineId,
        name: "Rice",
        quantity: 1,
        unit: "item",
        location_id: place.data?.id ?? null,
        date_type: "best_before",
        line_total: 4,
      },
    ],
  });
}

describe("receipt files", () => {
  it("can be read by people who can change groceries, and nobody else", async () => {
    const { path } = await addReceipt(member);
    expect((await upload(member, path)).error).toBeNull();

    const seen = await files(owner).download(path);
    expect(seen.data?.size).toBe(PHOTO.byteLength);
    for (const person of [viewer, outsider, { client: anonymousClient() }]) {
      expect((await files(person).download(path)).data).toBeNull();
      expect((await files(person).createSignedUrl(path, 60)).data).toBeNull();
      expect((await files(person).list(householdId)).data ?? []).toEqual([]);
    }
    // The address that would work if the bucket were public.
    const { publicUrl } = files(owner).getPublicUrl(path).data;
    expect((await fetch(publicUrl)).ok).toBe(false);
  });

  it("can only be stored once, in the place kept for them, by whoever added the receipt", async () => {
    const { path } = await addReceipt(member);
    expect((await upload(owner, path)).error).not.toBeNull();
    expect((await upload(outsider, path)).error).not.toBeNull();
    expect((await upload(member, `${householdId}/anything.jpg`)).error).not.toBeNull();
    expect((await upload(member, path, "text/html")).error).not.toBeNull();
    const big = Buffer.alloc(5 * 1024 * 1024 + 1);
    expect((await files(member).upload(path, big, { contentType: "image/jpeg" })).error).not.toBeNull();

    expect((await upload(member, path)).error).toBeNull();
    expect((await upload(member, path)).error?.message).toMatch(/already exists/i);
    const replaced = await files(member).upload(path, PHOTO, { contentType: "image/jpeg", upsert: true });
    expect(replaced.error).not.toBeNull();
  });

  it("go before their receipt does", async () => {
    const { id, path } = await addReceipt(member);
    await upload(member, path);
    const early = await member.client.rpc("delete_receipt", { p_receipt_id: id });
    expect(early.error?.message).toBe("files_remain");

    // The storage service answers politely and removes nothing.
    expect((await files(outsider).remove([path])).data).toEqual([]);
    expect((await files(viewer).remove([path])).data).toEqual([]);
    expect((await files(member).remove([path])).data).toHaveLength(1);
    expect((await member.client.rpc("delete_receipt", { p_receipt_id: id })).error).toBeNull();
  });

  it("go before their household does", async () => {
    const id = await createHousehold(owner, "Moving out");
    const { path } = await addReceipt(owner, { household: id });
    await upload(owner, path);
    const early = await owner.client.from("households").delete().eq("id", id);
    expect(early.error?.message).toBe("files_remain");

    await files(owner).remove([path]);
    expect((await owner.client.from("households").delete().eq("id", id)).error).toBeNull();
  });
});

describe("two people at once", () => {
  it("add the same file as one receipt", async () => {
    const hash = newHash();
    const [first, second] = await Promise.all([addReceipt(owner, { hash }), addReceipt(member, { hash })]);
    expect(first.id).toBe(second.id);
  });

  it("don't both read it", async () => {
    const { id } = await addReceipt(owner);
    const attempts = await Promise.all(
      [owner, member, owner, member].map(({ client }) =>
        client.rpc("start_receipt_reading", { p_receipt_id: id }),
      ),
    );
    expect(attempts.filter(({ error }) => error === null)).toHaveLength(1);
    expect(attempts.flatMap(({ error }) => error?.message ?? [])).toEqual(
      Array(3).fill("receipt_not_waiting"),
    );
  });

  it("confirm it as one purchase", async () => {
    const receipt = await readyReceipt(member);
    const results = await Promise.all([owner, member, member].map((person) => confirm(person, receipt, 4)));
    expect(results.map(({ error }) => error)).toEqual([null, null, null]);
    expect(new Set(results.map(({ data }) => data)).size).toBe(1);

    const items = await owner.client
      .from("purchase_items")
      .select("id, inventory_batches (id)")
      .eq("purchase_id", results[0]!.data!);
    expect(items.data).toHaveLength(1);
    expect(items.data![0]!.inventory_batches).toBeTruthy();
  });

  it("notice that two photos show the same purchase", async () => {
    const [first, second] = await Promise.all([readyReceipt(owner), readyReceipt(member)]);
    const results = await Promise.all([confirm(owner, first, 12.34), confirm(member, second, 12.34)]);
    expect(results.map(({ error }) => error?.message ?? "saved").sort()).toEqual([
      "duplicate_purchase",
      "saved",
    ]);
  });
});
