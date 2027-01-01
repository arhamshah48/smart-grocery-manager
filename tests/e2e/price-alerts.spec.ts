import { createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

test("hearing about it when something gets cheaper", async ({ page, browser }) => {
  test.slow();
  const [owner, viewer] = await Promise.all([createPerson("Wanda Watch"), createPerson("Vic Viewer")]);
  const householdId = await createHousehold(owner, "Patient House");
  await join(viewer, owner, householdId, "viewer");
  await signIn(page, owner);
  const main = page.getByRole("main");
  const row = (text: string) => main.getByRole("listitem").filter({ hasText: text });

  await test.step("There is no page for it while store prices are off", async () => {
    await page.goto("/shopping/price-alerts");
    await expect(page).toHaveURL(/\/shopping\/(lists|[0-9a-f-]{36})$/);
    await expect(page.getByRole("link", { name: "Price alerts" })).toHaveCount(0);
    const { error } = await owner.client
      .from("household_preferences")
      .update({ price_city: "Ottawa, ON" })
      .eq("household_id", householdId);
    expect(error).toBeNull();
  });

  await test.step("Watch something by name", async () => {
    await page.goto("/shopping/price-alerts");
    await page.getByLabel("What to watch").fill("Basmati rice");
    await page.getByRole("button", { name: "Add alert" }).click();
    await expect(row("Basmati rice").getByText(/^\$10\.95 for 3\.63.kg at Loblaws$/)).toBeVisible();
    await page.getByLabel("What to watch").fill("Lightbulbs");
    await page.getByRole("button", { name: "Add alert" }).click();
    await expect(row("Lightbulbs").getByText("No store has a price for this now")).toBeVisible();
  });

  await test.step("Or from its prices on a list", async () => {
    await page.goto("/shopping");
    await page.getByLabel("What do you need?").fill("plantains");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await row("Plantains")
      .getByRole("button", { name: /at Walmart/ })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Tell me when it's cheaper" }).click();
    await expect(dialog.getByRole("button", { name: "Stop price alerts" })).toBeVisible();
  });

  await test.step("A lower price at a later look becomes a notification", async () => {
    const { data } = await owner.client.from("price_alerts").select("id").eq("name", "Basmati rice").single();
    const offer = {
      currency_code: "CAD",
      store: "FreshCo",
      product: "Basmati Rice",
      price: 8.17,
      pack_quantity: 3.63,
      pack_unit: "kg",
      value: 0.2251,
      value_unit: "g",
    };
    const saved = await owner.client.rpc("save_price_check", {
      p_alert_id: data!.id,
      p_city: "Ottawa, ON",
      p_offer: offer,
    });
    expect(saved.data).toBe(true);
    await page.goto("/notifications");
    await expect(row("Basmati rice: 25% cheaper")).toContainText(/\$8\.17 for 3\.63.kg at FreshCo/);
    await page.getByRole("link", { name: "Basmati rice: 25% cheaper" }).click();
    await expect(row("Basmati rice")).toContainText("25% cheaper since");
  });

  await test.step("A viewer gets it too, and can't change what is watched", async () => {
    const context = await browser.newContext();
    const other = await context.newPage();
    await signIn(other, viewer);
    await other.goto("/shopping/price-alerts");
    await expect(other.getByText("25% cheaper since", { exact: false })).toBeVisible();
    await expect(other.getByLabel("What to watch")).toHaveCount(0);
    await expect(other.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
    await context.close();
  });

  await test.step("Stop watching", async () => {
    await page.getByRole("button", { name: "Remove Basmati rice" }).click();
    await expect(row("Basmati rice")).toHaveCount(0);
    await page.goto("/notifications");
    await expect(page.getByText("cheaper", { exact: false })).toHaveCount(0);
  });
});
