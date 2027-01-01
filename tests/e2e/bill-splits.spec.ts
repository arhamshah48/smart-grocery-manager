import { createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

// Drawn, like every receipt in tests/fixtures. Its total is read from the picture.
const PHOTO = "tests/fixtures/receipt-photo.jpg";

test("splits a bill from a photo between people in the household", async ({ page, browser }) => {
  test.slow();
  const [owner, member, viewer] = await Promise.all([
    createPerson("Olive Owner"),
    createPerson("Mo Member"),
    createPerson("Vic Viewer"),
  ]);
  const householdId = await createHousehold(owner, "Split Street");
  await join(member, owner, householdId, "member");
  await join(viewer, owner, householdId, "viewer");
  await signIn(page, owner);
  await openFromNavigation(page, "Expenses");
  const main = page.getByRole("main");
  const total = page.getByLabel("Total in CAD");

  await test.step("The photo fills in the bill", async () => {
    await main.getByRole("link", { name: "Split bills" }).click();
    await expect(main.getByText("Nothing split yet.", { exact: false })).toBeVisible();
    await main.getByRole("link", { name: "Split a bill" }).click();
    await page.getByLabel("Bill file").setInputFiles(PHOTO);
    await expect(page.getByAltText("The bill you chose")).toBeVisible();
    await expect(main.getByText("Check the details below", { exact: false })).toBeVisible({
      timeout: 45_000,
    });
    await expect(total).toHaveValue(/^\d+\.\d{2}$/);
    await expect(page.getByLabel("Store or restaurant")).not.toHaveValue("");
    await expect(main.getByText(/^Each pays \$/)).toBeVisible();
    // Neither the file nor a receipt is kept.
    const { count } = await owner.client.from("receipts").select("id", { count: "exact", head: true });
    expect(count).toBe(0);
  });

  await test.step("A file that isn't a bill is explained", async () => {
    await page
      .getByLabel("Bill file")
      .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Just notes") });
    await expect(main.getByText("That kind of file can't be read.", { exact: false })).toBeVisible();
  });

  await test.step("Mistakes are caught", async () => {
    await total.fill("");
    await main.getByLabel("Mo Member").uncheck();
    await main.getByLabel("Vic Viewer").uncheck();
    await main.getByRole("button", { name: "Split the bill" }).click();
    await expect(main.getByText("Enter the total.")).toBeVisible();
    await expect(main.getByText("Choose at least two people.")).toBeVisible();
  });

  await test.step("Each person's share is shown, and can be copied", async () => {
    await total.fill("20");
    await page.getByLabel("Store or restaurant").fill("Noodle House");
    await main.getByLabel("Mo Member").check();
    await main.getByLabel("Vic Viewer").check();
    await expect(main.getByText("Each pays $6.66 or $6.67")).toBeVisible();
    await main.getByRole("button", { name: "Split the bill" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Noodle House" })).toBeVisible();
    await expect(main.getByRole("listitem")).toHaveText([/Olive Owner \(you\)\$6\.67/, /\$6\.67/, /\$6\.66/]);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await main.getByRole("button", { name: "Copy to send" }).click();
    await expect(main.getByRole("button", { name: "Copied" })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("$20.00 between 3 people");
    expect(copied).toContain("Olive Owner: $6.67");
  });

  await test.step("Someone who can't see money still sees their own share", async () => {
    const context = await browser.newContext();
    const other = await context.newPage();
    await signIn(other, viewer);
    await other.goto("/expenses");
    await other.getByRole("link", { name: "the bills that are split with you" }).click();
    const row = other.getByRole("main").getByRole("listitem").filter({ hasText: "Noodle House" });
    await expect(row).toContainText(/Your share \$6\.6[67]/);
    await expect(other.getByRole("link", { name: "Split a bill" })).toHaveCount(0);
    await row.getByRole("link").click();
    await expect(other.getByText("Vic Viewer (you)")).toBeVisible();
    await expect(other.getByRole("button", { name: "Delete split" })).toHaveCount(0);
    await context.close();
  });

  await test.step("It isn't spending, and can be deleted", async () => {
    await page.getByRole("button", { name: "Delete split" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(main.getByText("Nothing split yet.", { exact: false })).toBeVisible();
    await page.goto("/expenses");
    await expect(page.getByText("No purchases")).toBeVisible();
  });
});

test("someone alone is pointed to inviting people", async ({ page }) => {
  const owner = await createPerson("Solo Sam");
  await createHousehold(owner, "Solo Street");
  await signIn(page, owner);
  await page.goto("/expenses/splits/new");
  await page.getByRole("main").getByRole("link", { name: "Go to your household" }).click();
  await expect(page).toHaveURL(/\/household$/);
});
