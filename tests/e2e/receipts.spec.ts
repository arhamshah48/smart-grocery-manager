import type { FileChooser, Page } from "@playwright/test";
import sharp from "sharp";
import { addGroceries, createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

// The receipts in tests/fixtures are drawn: the stores and purchases are made up.
const PHOTO = "tests/fixtures/receipt-photo.jpg";
const PDF = "tests/fixtures/receipt-online.pdf";
const READING = { timeout: 25_000 };

const line = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

async function addReceipt(page: Page, file: Parameters<FileChooser["setFiles"]>[0]) {
  await page.goto("/inventory/receipts");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose a photo or PDF" }).click();
  await (await chooser).setFiles(file);
}

test("a photo of a receipt becomes groceries, once someone has checked it", async ({ page }) => {
  test.slow();
  const person = await createPerson("Reese Eat");
  const householdId = await createHousehold(person, "Paper Trail");
  await addGroceries(person, householdId, "Sourdough loaf", { quantity: 1, place: "Pantry" });
  await signIn(page, person);
  let address = "";

  await test.step("The photo is read into lines", async () => {
    await addReceipt(page, PHOTO);
    await expect(page.getByRole("heading", { name: "Check the receipt" })).toBeVisible(READING);
    address = page.url();
    await expect(page.getByLabel("Store")).toHaveValue("Maple Market");
    await expect(page.getByLabel("Date on the receipt")).toHaveValue("2026-12-28");
    await expect(page.getByLabel("Total in CAD")).toHaveValue("27.01");
    await expect(page.getByRole("img", { name: "The receipt as it was photographed" })).toHaveJSProperty(
      "complete",
      true,
    );
    await expect(line(page, "Cheddar old")).toContainText("400 g, $8.99");
    await expect(line(page, "Deposit").getByLabel("What to do")).toHaveValue("keep");
    await expect(page.getByText("The lines add up to the total.")).toBeVisible();
  });

  await test.step("Something already on the shelf is pointed out", async () => {
    const bread = line(page, "Sourdough loaf");
    await expect(bread.getByLabel("Where it goes")).toHaveValue(/./);
  });

  await test.step("Nothing is in the inventory yet", async () => {
    await page.goto("/inventory");
    await expect(page.getByText("1 in stock")).toBeVisible();
    await page.goto(address);
  });

  await test.step("It asks for what a receipt can't say", async () => {
    await page.getByRole("button", { name: "Save and add 5 items" }).click();
    await expect(line(page, "Cheddar old").getByText("Choose a place.")).toBeVisible();
    await page.getByLabel("Put the 4 items without a place in").selectOption({ label: "Refrigerator" });
    await expect(line(page, "Cheddar old").getByText("Choose a place.")).toHaveCount(0);
    await line(page, "Cheddar old").getByLabel("Best before").fill("2027-02-14");
    await line(page, "Sparkling water").getByLabel("What to do").selectOption({ label: "Not an item" });
    await expect(
      page.getByText("The lines come to $4.99 less than the total", { exact: false }),
    ).toBeVisible();
    await line(page, "Sparkling water")
      .getByLabel("What to do")
      .selectOption({ label: "Only keep the price" });
    await page.getByRole("button", { name: "Edit Large eggs 12" }).click();
    await line(page, "Large eggs 12").getByLabel("Amount").fill("12");
    await line(page, "Large eggs 12").getByLabel("Name").fill("Eggs");
  });

  await test.step("Saving it adds exactly what was chosen", async () => {
    await page.getByRole("button", { name: "Save and add 4 items" }).click();
    await expect(page.getByText("Saved, and added 4 items")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Maple Market", level: 1 })).toBeInViewport();
    await expect(page.getByRole("listitem").filter({ hasText: "Eggs" })).toContainText("12 items");
    await expect(page.getByRole("listitem").filter({ hasText: "Sparkling water" })).toContainText(
      "Not in the inventory",
    );
    await expect(page.getByText("-$2.00")).toBeVisible();
    await page.goto("/inventory");
    await expect(page.getByText("5 in stock")).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("listitem").filter({ hasText: "Cheddar old" }),
    ).toContainText("400 g");
    await page.goto("/household/activity");
    await expect(page.getByText("added 4 items from a receipt, Maple Market")).toBeVisible();
  });

  await test.step("The same file leads back to it", async () => {
    await addReceipt(page, PHOTO);
    await expect(page.getByText("You've added this receipt before")).toBeVisible();
    await expect(page).toHaveURL(address);
  });

  await test.step("Another photo of it is noticed", async () => {
    const buffer = await sharp(PHOTO).jpeg({ quality: 88 }).toBuffer();
    await addReceipt(page, { name: "again.jpg", mimeType: "image/jpeg", buffer });
    await expect(
      page.getByText("A purchase with this date and total is already saved", { exact: false }),
    ).toBeVisible(READING);
    // The names it learned the first time.
    await expect(line(page, "Eggs")).toContainText("On the receipt: LARGE EGGS 12");
    for (const choice of await page.getByLabel("What to do").all())
      await choice.selectOption({ label: "Not an item" });
    await page.getByRole("button", { name: "Save purchase" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "You already saved a purchase" })).toBeVisible();
    await expect(page.getByRole("button", { name: "It's a different purchase, save it" })).toBeVisible();
    await page.getByRole("button", { name: "Delete receipt" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete receipt" }).click();
    await expect(page).toHaveURL("/inventory/receipts");
    await expect(
      page.getByRole("main").getByRole("listitem").filter({ hasText: "Maple Market" }),
    ).toHaveCount(1);
  });
});

test("a PDF is read, and lines can be added by hand", async ({ page }) => {
  const person = await createPerson("Dee Pdf");
  await createHousehold(person, "Portable Place");
  await signIn(page, person);
  await addReceipt(page, PDF);
  await expect(page.getByRole("heading", { name: "Check the receipt" })).toBeVisible(READING);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download the PDF" }).click();
  expect((await download).suggestedFilename()).toBe("receipt.pdf");

  await page.getByLabel("Put the 3 items without a place in").selectOption({ label: "Pantry" });
  await page.getByRole("button", { name: "Add a line" }).click();
  await page.getByRole("button", { name: "Save and add 4 items" }).click();
  await expect(page.getByText("Enter what it is.")).toBeVisible();
  await page.getByRole("button", { name: "Remove this line" }).click();
  await page.getByRole("button", { name: "Save and add 3 items" }).click();
  await expect(page.getByText("Saved, and added 3 items")).toBeVisible();
});

test("says what is wrong with a file that can't be used", async ({ page }) => {
  const person = await createPerson("Rong File");
  await createHousehold(person, "Error End");
  await signIn(page, person);

  await addReceipt(page, {
    name: "receipt.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("<html></html>"),
  });
  await expect(page.getByRole("alert").filter({ hasText: "That kind of file can't be read" })).toBeVisible();
  await addReceipt(page, {
    name: "big.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(4 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole("alert").filter({ hasText: "over 4 MB" })).toBeVisible();

  const wall = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#998877" } })
    .jpeg()
    .toBuffer();
  await addReceipt(page, { name: "wall.jpg", mimeType: "image/jpeg", buffer: wall });
  await expect(page.getByText("There was no text we could make out", { exact: false })).toBeVisible(READING);
  await expect(page.getByRole("link", { name: "Type it in instead" })).toBeVisible();
  await page.goto("/inventory/receipts");
  await expect(page.getByText("Couldn't be read")).toBeVisible();
});

test("receipts stay between the people who can change groceries", async ({
  page,
  browser,
  consoleErrors,
}) => {
  const [owner, viewer, outsider] = await Promise.all([
    createPerson("Olga Owner"),
    createPerson("Vito Viewer"),
    createPerson("Otto Outsider"),
  ]);
  const householdId = await createHousehold(owner, "Private Parade");
  await Promise.all([join(viewer, owner, householdId, "viewer"), createHousehold(outsider, "Nosy Nook")]);
  await signIn(page, owner);
  await addReceipt(page, PDF);
  await expect(page.getByRole("heading", { name: "Check the receipt" })).toBeVisible(READING);
  const address = page.url();
  expect((await page.request.get(`${address}/file`)).headers()).toMatchObject({
    "content-type": "application/pdf",
    "content-disposition": 'attachment; filename="receipt.pdf"',
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
  });

  for (const person of [viewer, outsider]) {
    const context = await browser.newContext();
    const other = await context.newPage();
    await signIn(other, person);
    await other.goto(address);
    await expect(other.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
    expect((await other.request.get(`${address}/file`)).status()).toBe(404);
    await context.close();
  }
  const signedOut = await browser.newContext();
  const response = await signedOut.request.get(`${address}/file`, { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/login");
  await signedOut.close();

  await page.context().clearCookies();
  await signIn(page, viewer);
  await page.goto("/inventory/receipts");
  await expect(page.getByText("Viewers can't add groceries", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose a photo or PDF" })).toHaveCount(0);
  consoleErrors.length = 0; // The browser logs the 404s itself.
});
