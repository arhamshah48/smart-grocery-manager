import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createHousehold, createPerson, dateIn, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

const row = (page: Page, text: string) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: text });

test("records purchases and keeps to a budget", async ({ page }) => {
  test.slow();
  const person = await createPerson("Penny Wise");
  const householdId = await createHousehold(person, "Cent Street");
  await person.client.rpc("record_purchase", {
    p_household_id: householdId,
    p_request_id: randomUUID(),
    p_purchased_on: dateIn(-40),
    p_total: 50,
    p_store_name: "Old Store",
  });
  await signIn(page, person);
  await openFromNavigation(page, "Expenses");
  await expect(page.getByText("No purchases")).toBeVisible();
  await expect(page.getByText("There is no budget yet.")).toBeVisible();

  await test.step("A purchase with lines, tax and a discount", async () => {
    await page.getByRole("link", { name: "Record a purchase" }).click();
    await page.getByRole("button", { name: "Record purchase" }).click();
    await expect(page.getByLabel("Total in CAD")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Total in CAD")).toBeFocused();
    await page.getByLabel("Store").fill("Corner Shop");
    await page.getByLabel("Total in CAD").fill("21.30");
    await page.getByLabel("Paid with").selectOption({ label: "Debit" });
    await page.getByRole("button", { name: "Add a line" }).click();
    await page.getByLabel("What", { exact: true }).fill("Cat food");
    await page.getByLabel("Price in CAD").fill("22.00");
    await page.getByLabel("Category").selectOption({ label: "Household essentials" });
    await page.getByLabel("Money off in CAD").fill("2");
    await page.getByRole("button", { name: "Add a tax" }).click();
    await page.getByLabel("Tax", { exact: true }).fill("HST");
    await page.getByLabel("Amount in CAD").fill("1.30");
    await expect(page.getByText("The lines add up to the total.")).toBeVisible();
    await page.getByRole("button", { name: "Record purchase" }).click();
    await expect(page.getByText("Purchase recorded")).toBeVisible();
    await expect(page.getByText("in 1 purchase", { exact: true })).toBeVisible();
    await expect(row(page, "Household essentials")).toContainText("$22.00");
    await expect(row(page, "Money off")).toContainText("-$2.00");
  });

  await test.step("The same one twice is questioned", async () => {
    await page.goto("/expenses/new");
    await page.getByLabel("Total in CAD").fill("21.30");
    await page.getByRole("button", { name: "Record purchase" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "You already saved a purchase" })).toBeVisible();
    await page.goto("/expenses");
    await expect(page.getByText("in 1 purchase", { exact: true })).toBeVisible();
  });

  await test.step("A budget, and going over it", async () => {
    await page.getByRole("button", { name: "Set a budget" }).click();
    await page.getByRole("dialog").getByLabel("Amount in CAD").fill("40");
    await page.getByRole("button", { name: "Save budget" }).click();
    await expect(page.getByText("$18.70 left of $40.00", { exact: false })).toBeVisible();
    await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow", "53");

    await page.getByRole("link", { name: /^Corner Shop/ }).click();
    await page.getByRole("link", { name: "Edit", exact: true }).click();
    await page.getByLabel("Total in CAD").fill("45.30");
    await page.getByLabel("Price in CAD").fill("46");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Purchase saved")).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: "$45.30" })).toBeVisible();
    await page.goto("/expenses");
    await expect(page.getByText("$5.30 over the budget of $40.00.")).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByText("$45.30")).toBeVisible();
  });

  await test.step("Earlier months, from the numbers under the chart", async () => {
    await page.goto("/expenses");
    await page.getByText("Show the numbers").click();
    await page.getByRole("table").getByRole("link").last().click();
    await expect(row(page, "Old Store").first()).toContainText("$50.00");
    await expect(page.getByText("There was no budget this month.")).toBeVisible();
  });

  await test.step("Deleting one takes it out of the spending", async () => {
    await page.goto("/expenses");
    await page.getByRole("link", { name: /^Corner Shop/ }).click();
    await page.getByRole("button", { name: "Delete purchase" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL("/expenses");
    await expect(page.getByText("No purchases")).toBeVisible();
  });
});

test("an owner can keep money to themselves", async ({ page, browser }) => {
  const [owner, member] = await Promise.all([createPerson("Olive Owner"), createPerson("Max Member")]);
  const householdId = await createHousehold(owner, "Quiet Quarter");
  await join(member, owner, householdId, "member");
  const purchase = await owner.client.rpc("record_purchase", {
    p_household_id: householdId,
    p_request_id: randomUUID(),
    p_purchased_on: dateIn(0),
    p_total: 77.77,
    p_store_name: "Secret Shop",
  });
  expect(purchase.error).toBeNull();
  await signIn(page, owner);
  await page.goto("/settings/household");
  await page.getByLabel("Who can see money").selectOption({ label: "Owners and administrators" });
  await page
    .locator("form")
    .filter({ has: page.getByLabel("Who can see money") })
    .getByRole("button", { name: "Save changes" })
    .click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.goto("/expenses");
  await page.getByRole("link", { name: /^Secret Shop/ }).click();
  await expect(page.getByRole("heading", { name: "Secret Shop" })).toBeVisible();
  const address = page.url();

  const context = await browser.newContext();
  const other = await context.newPage();
  await signIn(other, member);
  for (const path of [
    "/expenses",
    "/expenses/new",
    "/dashboard",
    "/household/activity",
    "/inventory/receipts",
  ]) {
    await other.goto(path);
    await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(other.getByText("77.77", { exact: false })).toHaveCount(0);
    await expect(other.getByText("Secret Shop", { exact: false }), path).toHaveCount(0);
  }
  await other.goto(address);
  await expect(other.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  await other.goto("/inventory/new");
  await expect(other.getByLabel(/price/i)).toHaveCount(0);
  await context.close();
});
