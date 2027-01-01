import { createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

test("where to buy what is on the list for the least", async ({ page, browser, consoleErrors }) => {
  test.slow();
  const [owner, viewer] = await Promise.all([createPerson("Penny Price"), createPerson("Vic Viewer")]);
  const householdId = await createHousehold(owner, "Bargain Bay");
  await join(viewer, owner, householdId, "viewer");
  await signIn(page, owner);
  await openFromNavigation(page, "Shopping");
  const main = page.getByRole("main");
  const row = (text: string) => main.getByRole("listitem").filter({ hasText: text });
  const write = async (text: string) => {
    await page.getByLabel("What do you need?").fill(text);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByLabel("What do you need?")).toHaveValue("");
  };

  await test.step("Nothing is looked up before a city is chosen", async () => {
    await write("plantains, basmati rice, okra, lightbulbs");
    await expect(main.getByText("sent to HuntPrice", { exact: false })).toBeVisible();
    await expect(main.getByText("at Walmart", { exact: false })).toHaveCount(0);
    const refused = await page.request.get(`${page.url()}/prices`);
    expect(refused.status()).toBe(404);
  });

  await test.step("Each thing shows its cheapest store", async () => {
    await page.getByLabel("Nearest city").selectOption("Ottawa, ON");
    await page.getByRole("button", { name: "Show prices" }).click();
    await expect(
      row("Plantains").getByRole("button", { name: /^\$1\.04 for about 0\.3.kg at Walmart/ }),
    ).toBeVisible();
    // By weight, although another store's small bag has a lower price.
    await expect(
      row("Basmati rice").getByRole("button", { name: /^\$10\.95 for 3\.63.kg at Loblaws/ }),
    ).toBeVisible();
    await expect(main.getByText("No price found for Lightbulbs.")).toBeVisible();
    await expect(row("Cheapest for")).toContainText(["Walmart", "Loblaws"]);
    await expect(main.getByText("updated December 27, 2026", { exact: false })).toBeVisible();
  });

  await test.step("A long product name doesn't push the page sideways", async () => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });

  await test.step("And what the other stores ask", async () => {
    await row("Plantains")
      .getByRole("button", { name: /at Walmart/ })
      .click();
    const dialog = page.getByRole("dialog", { name: "Plantains in Ottawa, ON" });
    await expect(dialog.getByRole("listitem")).toHaveText([/Walmart.*\$1\.04.*about/, /Voila.*\$1\.79/]);
    await expect(dialog.getByText("Tostones", { exact: false })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Close" }).click();
  });

  await test.step("A viewer sees them too, and can't change the city", async () => {
    const context = await browser.newContext();
    const other = await context.newPage();
    await signIn(other, viewer);
    await other.goto("/shopping");
    await expect(other.getByRole("button", { name: /^\$1\.04 for about 0\.3.kg at Walmart/ })).toBeVisible();
    await other.goto("/settings/groceries");
    await expect(other.getByText("Looked up for Ottawa, ON.")).toBeVisible();
    await context.close();
  });

  await test.step("The list works when the price service doesn't", async () => {
    await page.getByRole("link", { name: "Edit lists" }).click();
    await page.getByLabel("New list").fill("Hardware");
    await page.getByRole("button", { name: /^Add/ }).click();
    await page.getByRole("link", { name: "Hardware" }).first().click();
    await write("broken lamp");
    await expect(main.getByText("We can't get prices right now.", { exact: false })).toBeVisible();
    await main.getByRole("checkbox", { name: "Broken lamp" }).check();
    await expect(main.getByRole("heading", { name: /In the basket/ })).toBeVisible();
    consoleErrors.length = 0; // The browser logs the refused prices itself.
  });

  await test.step("They can be turned off", async () => {
    await page.goto("/settings/groceries");
    await page.getByLabel("Nearest city").selectOption("");
    await page.getByRole("button", { name: "Save city" }).click();
    await expect(page.getByText("Store prices are off")).toBeVisible();
    await page.goto("/shopping");
    await expect(main.getByText("sent to HuntPrice", { exact: false })).toBeVisible();
    await expect(main.getByText("at Walmart", { exact: false })).toHaveCount(0);
  });
});
