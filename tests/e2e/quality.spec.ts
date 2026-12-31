import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  addGroceries,
  createHousehold,
  createPerson,
  invite,
  newEmail,
  type TestPerson,
} from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

const SIGNED_OUT = ["/login", "/signup", "/forgot-password"];
const SIGNED_IN = [
  "/dashboard",
  "/household",
  "/household/activity",
  "/settings",
  "/settings/household",
  "/settings/groceries",
  "/inventory",
  "/inventory?show=low",
  "/inventory?q=nothing-like-this",
  "/inventory/new",
  "/households/new",
];

/** One of everything a row can show, so every colour is checked. */
async function stockTheKitchen(person: TestPerson, householdId: string) {
  const long = "Supercalifragilisticexpialidocious-brand seven-grain sprouted sourdough sandwich loaf";
  const [first] = await Promise.all([
    addGroceries(person, householdId, long.slice(0, 80), { daysLeft: 2, place: "Kitchen cabinet" }),
    addGroceries(person, householdId, "Formula", { daysLeft: -3, dateType: "expiry", place: "Pantry" }),
    addGroceries(person, householdId, "Yogurt", { daysLeft: -1, quantity: 750.125, unit: "g" }),
    addGroceries(person, householdId, "Spinach", { daysLeft: 0 }),
    addGroceries(person, householdId, "Tofu", { daysLeft: 6 }),
    addGroceries(person, householdId, "Peas", { daysLeft: 400, place: "Freezer" }),
    addGroceries(person, householdId, "Salt", { quantity: 99999.999, unit: "fl_oz" }),
  ]);
  return first;
}

async function expectAccessible(page: Page, where: string, { except = [] as string[] } = {}) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .disableRules(except)
    .analyze();
  const problems = violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`,
  );
  expect.soft(problems, where).toEqual([]);
}

async function expectNoSidewaysScroll(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect.soft(overflow, `${where} scrolls sideways`).toBeLessThanOrEqual(0);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`pages are accessible and fit the screen in ${colorScheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const path of SIGNED_OUT) {
      await page.goto(path);
      await expectAccessible(page, path);
      await expectNoSidewaysScroll(page, path);
    }

    const person = await createPerson("Alexandria Featherstonehaugh-Wrigglesworth");
    const householdId = await createHousehold(person, "The Featherstonehaugh-Wrigglesworth Family Household");
    await invite(person, householdId, newEmail("someone-with-a-very-long-address"), "administrator");
    const { productId } = await stockTheKitchen(person, householdId);
    await signIn(page, person);
    for (const path of [...SIGNED_IN, `/inventory/${productId}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page, path);
      await expectNoSidewaysScroll(page, path);
    }

    await page.goto("/household");
    await page.getByRole("button", { name: "Invite someone" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "the invitation dialog");

    await page.goto("/inventory");
    await page.getByRole("button", { name: "Actions for Yogurt, Refrigerator" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    // A menu opens outside the page's landmarks. Focus moves into it, so nobody has to find it.
    await expectAccessible(page, "the menu for one item", { except: ["region"] });
    await page.getByRole("menuitem", { name: "Edit details" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "the dialog for editing an item");
  });
}

test("sends protective headers with a fresh nonce each time", async ({ request }) => {
  const [first, second] = [await request.get("/login"), await request.get("/login")];
  const headers = first.headers();
  const nonce = /'nonce-([^']+)'/.exec(headers["content-security-policy"] ?? "")?.[1];
  expect(nonce).toBeTruthy();
  expect(second.headers()["content-security-policy"]).not.toContain(nonce!);
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("never lets shared caches keep private pages", async ({ page }) => {
  const person = await createPerson("Private");
  await createHousehold(person, "Uncached");
  await signIn(page, person);
  const response = await page.goto("/dashboard");
  expect(response?.headers()["cache-control"]).toMatch(/no-store|private/);
});

test("can be installed", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/dashboard" });
  for (const { src } of manifest.icons) expect((await request.get(src)).ok()).toBe(true);
});

test("remembers the chosen theme without a flash of the other one", async ({ page }) => {
  const person = await createPerson("Night Owl");
  await createHousehold(person, "Dark House");
  await signIn(page, person);
  await page.goto("/settings");
  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload({ waitUntil: "commit" });
  await page.waitForSelector("body");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("shows a helpful page for addresses that don't exist", async ({ page, consoleErrors }) => {
  const person = await createPerson("Lost");
  await createHousehold(person, "Somewhere");
  await signIn(page, person);
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  consoleErrors.length = 0; // The browser logs the 404 itself.
});
