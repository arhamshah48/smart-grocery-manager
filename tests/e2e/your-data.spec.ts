import { readFile } from "node:fs/promises";
import { addGroceries, createHousehold, createPerson, join, PASSWORD } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

test("someone can take a copy of their data, without what their role hides", async ({ page }) => {
  const [owner, member, stranger] = await Promise.all([
    createPerson("Olga Owner"),
    createPerson("Milo Member"),
    createPerson("Sky Stranger"),
  ]);
  const shared = await createHousehold(owner, "Copy Corner");
  const elsewhere = await createHousehold(stranger, "Not Theirs");
  await join(member, owner, shared, "member");
  await Promise.all([
    addGroceries(owner, shared, "Exported eggs"),
    addGroceries(stranger, elsewhere, "Secret sauce"),
  ]);
  const hide = await owner.client.rpc("set_money_visibility", {
    p_household_id: shared,
    p_minimum_role: "administrator",
  });
  expect(hide.error).toBeNull();
  const purchase = await owner.client.rpc("record_purchase", {
    p_household_id: shared,
    p_request_id: crypto.randomUUID(),
    p_purchased_on: new Date().toISOString().slice(0, 10),
    p_total: 1234.5,
    p_store_name: "Hidden store",
  });
  expect(purchase.error).toBeNull();

  const copyFor = async (person: typeof owner) => {
    await signIn(page, person);
    await page.goto("/settings");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download my data" }).click();
    const text = await readFile(await (await download).path(), "utf8");
    await page.context().clearCookies();
    return text;
  };
  const mine = await copyFor(member);
  const copy = JSON.parse(mine);
  expect(copy.account).toMatchObject({ email: member.email, display_name: "Milo Member" });
  expect(copy.households).toHaveLength(1);
  expect(copy.households[0]).toMatchObject({ my_role: "member", purchases: [], budgets: [] });
  expect(copy.households[0].products[0].name).toBe("Exported eggs");
  expect(mine).not.toMatch(/Hidden store|1234\.5|Secret sauce|Not Theirs|request_id/);
  expect(await copyFor(owner)).toContain("Hidden store");
});

test("an account can be deleted, with the households nobody else is in", async ({ page }) => {
  const [leaver, other] = await Promise.all([createPerson("Leaving Lee"), createPerson("Staying Sam")]);
  const alone = await createHousehold(leaver, "Only Lee");
  const shared = await createHousehold(leaver, "Lee and Sam");
  await join(other, leaver, shared, "member");
  await addGroceries(leaver, shared, "Left behind");
  await signIn(page, leaver);
  await page.goto("/settings");
  await expect(page.getByText("You're the only owner of Lee and Sam", { exact: false })).toBeVisible();

  const members = await leaver.client
    .from("household_members")
    .select("id")
    .eq("household_id", shared)
    .eq("user_id", other.id)
    .single();
  const promoted = await leaver.client.rpc("change_household_member_role", {
    p_member_id: members.data!.id,
    p_role: "owner",
  });
  expect(promoted.error).toBeNull();

  await page.reload();
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Nobody else is in Only Lee");
  await dialog.getByLabel("Your password").fill("not my password");
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(dialog.getByText("That isn't your password.")).toBeVisible();
  await dialog.getByLabel("Your password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("Your account and its data are deleted.")).toBeVisible();

  await page.getByLabel("Email").fill(leaver.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match an account.")).toBeVisible();

  const [households, history] = await Promise.all([
    other.client.from("households").select("id").in("id", [alone, shared]),
    other.client.from("inventory_movements").select("actor_name").eq("household_id", shared),
  ]);
  expect(households.data).toEqual([{ id: shared }]);
  expect(history.data).toEqual([{ actor_name: "Someone who left" }]);
});

test("without a connection, pages say so and nothing private is kept", async ({
  page,
  context,
  consoleErrors,
}) => {
  const person = await createPerson("Tunnel Tess");
  const householdId = await createHousehold(person, "Signal Hill");
  await addGroceries(person, householdId, "Private pickles");
  await signIn(page, person);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.goto("/inventory");
  await expect(page.getByText("Private pickles").first()).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText("You're offline. Changes can't be saved.")).toBeVisible();
  await page.goto("/inventory").catch(() => undefined);
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  const kept = await page.evaluate(async () => {
    const urls = [];
    for (const name of await caches.keys()) {
      for (const { url } of await (await caches.open(name)).keys()) urls.push(new URL(url).pathname);
    }
    return urls.sort();
  });
  expect(kept).toEqual(["/icon.svg", "/offline.html"]);

  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByText("Private pickles").first()).toBeVisible();
  // The browser itself logs each request that failed while offline. Anything else still counts.
  const expected = /ERR_INTERNET_DISCONNECTED|ERR_FAILED/;
  consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter((text) => !expected.test(text)));
});

test("the health check answers without an account, and gives nothing away", async ({ request }) => {
  const response = await request.get("/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});
