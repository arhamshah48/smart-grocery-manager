import { addGroceries, createHousehold, createPerson, dateIn } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

// The products come from tests/support/product-catalogue.mjs.

test("a typed barcode fills in the form, and is remembered", async ({ page }) => {
  const person = await createPerson("Scarlett Scan");
  const householdId = await createHousehold(person, "Bar Street");
  await addGroceries(person, householdId, "Oat milk", { quantity: 1, unit: "l" });
  await signIn(page, person);
  await page.goto("/inventory/new");
  await page
    .getByRole("navigation", { name: "Ways to add groceries" })
    .getByRole("link", { name: "Scan" })
    .click();
  const number = page.getByLabel("Or type the number");

  await test.step("A wrong digit is caught before anything is looked up", async () => {
    await number.fill("0068700011826");
    await number.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "One of those digits is wrong" })).toBeVisible();
  });

  await test.step("The catalogue knows this one", async () => {
    await number.fill("0068700011825");
    await number.press("Enter");
    await expect(page.getByText("Product details from Open Food Facts", { exact: false })).toBeVisible();
    await expect(page.getByLabel("What is it?")).toHaveValue("2% milk");
    await expect(page.getByLabel("In each")).toHaveValue("2");
    await expect(page.getByLabel("Unit")).toHaveValue("l");
    await expect(page.getByLabel("Brand")).toHaveValue("Dairy Maid");
    await expect(page.getByLabel("Category").locator("option:checked")).toHaveText("Dairy");
    // It can't know these, so it doesn't pretend to.
    await expect(page.getByLabel("Date", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Price in CAD")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Oat milk" })).toBeVisible();
  });

  await test.step("They correct it and add two", async () => {
    await page.getByLabel("What is it?").fill("Milk");
    await page.getByLabel("How many packages").fill("2");
    await page.getByLabel("Date", { exact: true }).fill(dateIn(9));
    await page.getByRole("button", { name: "Add to inventory" }).click();
    await expect(page.getByText("Added 4 L of Milk to Refrigerator")).toBeVisible();
    await expect(number).toBeFocused();
    await expect(number).toHaveValue("");
  });

  await test.step("Next time, the correction comes back", async () => {
    // Without its leading zeros, the way it is printed in North America.
    await number.fill("068700011825");
    await number.press("Enter");
    await expect(page.getByText("Your household has added this before", { exact: false })).toBeVisible();
    await expect(page.getByLabel("What is it?")).toHaveValue("Milk");
    await expect(page.getByLabel("In each")).toHaveValue("2");
    await expect(page.getByText("You have 4 L.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Scan something else" }).click();
    await expect(number).toBeFocused();
  });
});

test("groceries can be added when the catalogue is no help", async ({ page }) => {
  const person = await createPerson("Hugo Hand");
  await createHousehold(person, "Offline Road");
  await signIn(page, person);
  await page.goto("/inventory/scan");
  const number = page.getByLabel("Or type the number");

  await number.fill("96385074");
  await number.press("Enter");
  await expect(page.getByText("No one has listed this one yet", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Scan something else" }).click();

  await number.fill("5901234123457");
  await number.press("Enter");
  await expect(page.getByText("The product catalogue didn't answer", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Add to inventory" }).click();
  await expect(page.getByText("Enter what it is.")).toBeVisible();
  await page.getByLabel("What is it?").fill("Buckwheat");
  await page.getByLabel("In each").fill("500");
  await page.getByLabel("Unit").selectOption("g");
  await page.getByRole("button", { name: "Add to inventory" }).click();
  await expect(page.getByText("Added 500 g of Buckwheat")).toBeVisible();
});

test("says so when there is no camera", async ({ page }) => {
  const person = await createPerson("Desk Top");
  await createHousehold(person, "Tower Block");
  await signIn(page, person);
  await page.goto("/inventory/scan");
  await page.getByRole("button", { name: "Start the camera" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Type the number instead" })).toBeVisible();
});

test("what is bought often takes one tap", async ({ page }) => {
  const person = await createPerson("Una Usual");
  const householdId = await createHousehold(person, "Habit Hill");
  await addGroceries(person, householdId, "Bananas", { quantity: 6, place: "Pantry" });
  await addGroceries(person, householdId, "Caviar", { quantity: 1 });
  await signIn(page, person);
  await page.goto("/inventory/new");
  await expect(page.getByRole("heading", { name: "Usual" })).toHaveCount(0);

  await addGroceries(person, householdId, "Bananas", { quantity: 5, place: "Pantry" });
  await page.reload();
  await expect(page.getByRole("button", { name: /Caviar/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Bananas 5 items" }).click();
  const toast = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Added 5 items of Bananas to Pantry, without a date" });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone")).toBeVisible();
});
