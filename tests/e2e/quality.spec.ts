import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  addGroceries,
  chooseKitchen,
  createHousehold,
  createPerson,
  dateIn,
  invite,
  join,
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
  "/settings/food",
  "/inventory",
  "/inventory?show=low",
  "/inventory?q=nothing-like-this",
  "/inventory/new",
  "/inventory/scan",
  "/inventory/receipts",
  "/shopping",
  "/shopping/lists",
  "/kitchen-assistant?show=almost",
  "/kitchen-assistant?show=soon",
  "/kitchen-assistant?show=new",
  "/kitchen-assistant/recipes/c0000000-0000-4000-8000-000000000001",
  "/meal-planner",
  "/meal-planner?week=2020-01-01",
  "/notifications",
  "/expenses",
  "/expenses?month=2020-01",
  "/expenses/new",
  "/expenses/splits",
  "/expenses/splits/new",
  "/households/new",
];

/** One of everything a row can show, so every colour is checked. */
async function stockTheKitchen(person: TestPerson, householdId: string) {
  const long = "Supercalifragilisticexpialidocious-brand sourdough loaf with chocolate milk bits";
  // Twice, so it is also one of the usual groceries.
  await addGroceries(person, householdId, long, { place: "Kitchen cabinet" });
  const [first] = await Promise.all([
    addGroceries(person, householdId, long, { daysLeft: 2, place: "Kitchen cabinet" }),
    addGroceries(person, householdId, "Formula", {
      daysLeft: -3,
      dateType: "expiry",
      place: "Pantry",
    }),
    addGroceries(person, householdId, "Yogurt", { daysLeft: -1, quantity: 750.125, unit: "g" }),
    addGroceries(person, householdId, "Spinach", { daysLeft: 0 }),
    addGroceries(person, householdId, "Tofu", { daysLeft: 6 }),
    addGroceries(person, householdId, "Peas", { daysLeft: 400, place: "Freezer" }),
    addGroceries(person, householdId, "Salt", { quantity: 99999.999, unit: "fl_oz" }),
  ]);
  return first;
}

/** A list with something in the basket, and money spent in two months. */
async function goShopping({ client }: TestPerson, householdId: string) {
  const long = "Supercalifragilisticexpialidocious-brand dishwasher tablets";
  const list = await client.from("shopping_lists").select("id").eq("household_id", householdId).single();
  if (list.error) throw list.error;
  const [inBasket, toBuy] = [randomUUID(), randomUUID()];
  const purchase = (daysAgo: number, storeName: string) =>
    client.rpc("record_purchase", {
      p_household_id: householdId,
      p_request_id: randomUUID(),
      p_purchased_on: dateIn(-daysAgo),
      p_total: 123456.78,
      p_store_name: storeName,
      p_taxes: [{ label: "HST", amount: 6.78 }],
      p_items: [{ name: long, line_total: 123450 }, { name: "Spinach" }],
    });
  const results = [
    await client.rpc("add_shopping_items", {
      p_list_id: list.data.id,
      p_items: [
        { id: inBasket, name: long, note: long },
        { id: toBuy, name: "Spinach", quantity: 12.5, unit: "kg" },
      ],
    }),
    await client.rpc("set_shopping_item_bought", { p_item_id: inBasket, p_is_bought: true }),
    await client.rpc("set_budget", { p_household_id: householdId, p_amount: 100 }),
    await purchase(35, "Old Store"),
    await purchase(0, long),
  ];
  for (const { error } of results) if (error) throw error;
  return { listId: list.data.id, purchaseId: results.at(-1)!.data as string };
}

async function expectAccessible(page: Page, where: string, { except = [] as string[] } = {}) {
  // The title arrives with the page's data, a moment after the page.
  await expect(page).toHaveTitle(/./);
  // axe can't measure text on a gradient, so everything is measured on its strongest colour.
  await page.addStyleTag({ content: "[data-glow] { background: var(--glow-peak) !important }" });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .disableRules(except)
    .analyze();
  const problems = violations.map(
    ({ id, nodes }) =>
      `${id}: ${nodes.map(({ target, any }) => `${target.join(" ")} ${JSON.stringify(any[0]?.data ?? "")}`).join(", ")}`,
  );
  expect.soft(problems, where).toEqual([]);
}

async function expectNoSidewaysScroll(page: Page, where: string) {
  // The size of the screen, not window.innerWidth: phones zoom out to fit a page that is too wide.
  const { width } = page.viewportSize()!;
  const tooWide = await page.evaluate((screenWidth) => {
    if (document.documentElement.scrollWidth <= screenWidth && window.innerWidth <= screenWidth) return [];
    return [...document.querySelectorAll("main *")]
      .filter((element) => element.getBoundingClientRect().right > screenWidth)
      .map(
        (element) => `${element.tagName} ${element.getAttribute("name") ?? element.textContent.slice(0, 40)}`,
      );
  }, width);
  expect.soft(tooWide, `${where} scrolls sideways`).toEqual([]);
}

/** Long names everywhere, because those are what break a layout. */
async function enterFullKitchen(page: Page, colorScheme: "light" | "dark") {
  await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
  const person = await createPerson("Alexandria Featherstonehaugh-Wrigglesworth");
  const householdId = await createHousehold(person, "The Featherstonehaugh-Wrigglesworth Family Household");
  await invite(person, householdId, newEmail("someone-with-a-very-long-address"), "administrator");
  const { productId } = await stockTheKitchen(person, householdId);
  const { listId, purchaseId } = await goShopping(person, householdId);
  await chooseKitchen(person, householdId, "vegetarian");
  await signIn(page, person);
  return { productId, listId, purchaseId };
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`split bills are accessible and fit the screen in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const [owner, member] = await Promise.all([
      createPerson("Alexandria Featherstonehaugh-Wrigglesworth"),
      createPerson("Bartholomewfeatherstonehaughwrigglesworth"),
    ]);
    const householdId = await createHousehold(owner, "Split Street");
    await join(member, owner, householdId, "member");
    const { data: splitId, error } = await owner.client.rpc("create_bill_split", {
      p_household_id: householdId,
      p_request_id: randomUUID(),
      p_store_name: "The Extraordinarily Long Name Of A Restaurant By The Harbour",
      p_billed_on: dateIn(-400),
      p_total: 123456.77,
      p_people: [owner.id, member.id],
    });
    expect(error).toBeNull();
    await signIn(page, owner);
    for (const path of ["/expenses/splits", "/expenses/splits/new", `/expenses/splits/${splitId}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (path.endsWith("new")) await page.getByLabel("Total in CAD").fill("123456.77");
      await expectAccessible(page, path);
      await expectNoSidewaysScroll(page, path);
    }
  });

  // In parts, so that each stays well inside its time on a slow computer and they run side by side.
  test(`signed-out pages are accessible and fit the screen in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const path of SIGNED_OUT) {
      await page.goto(path);
      await expectAccessible(page, path);
      await expectNoSidewaysScroll(page, path);
    }
  });

  for (const part of [0, 1]) {
    test(`pages are accessible and fit the screen in ${colorScheme}, part ${part + 1}`, async ({ page }) => {
      test.slow();
      const { productId, listId, purchaseId } = await enterFullKitchen(page, colorScheme);
      const paths = [
        ...SIGNED_IN,
        `/inventory/${productId}`,
        `/shopping/${listId}/put-away`,
        `/expenses/${purchaseId}`,
        `/expenses/${purchaseId}/edit`,
      ];
      for (const path of paths.filter((_, index) => index % 2 === part)) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectAccessible(page, path);
        await expectNoSidewaysScroll(page, path);
      }
    });
  }

  test(`dialogs are accessible in ${colorScheme}`, async ({ page }) => {
    test.slow();
    await enterFullKitchen(page, colorScheme);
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

    await page.goto("/shopping");
    await page.getByRole("button", { name: "Edit Spinach" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "the dialog for something on a list");

    await page.goto("/kitchen-assistant/ask");
    await page.getByLabel("Your question").fill("Invent something");
    await page.getByLabel("Your question").press("Enter");
    await expect(page.getByRole("button", { name: "Keep recipe" })).toBeVisible();
    await expectAccessible(page, "an answer with a new recipe");
    await expectNoSidewaysScroll(page, "an answer with a new recipe");

    await page.goto("/expenses");
    await page.getByRole("button", { name: "Change budget" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "the dialog for the budget");
  });

  test(`store prices are accessible and fit the screen in ${colorScheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const person = await createPerson("Penny Price");
    const householdId = await createHousehold(person, "Bargain Bay");
    const { listId } = await goShopping(person, householdId);
    const { client } = person;
    const results = await Promise.all([
      client.rpc("add_shopping_items", {
        p_list_id: listId,
        p_items: [{ id: randomUUID(), name: "Basmati rice" }],
      }),
      client
        .from("household_preferences")
        .update({ price_city: "Ottawa, ON" })
        .eq("household_id", householdId),
    ]);
    for (const { error } of results) if (error) throw error;
    await signIn(page, person);
    await page.goto(`/shopping/${listId}`);
    await expect(page.getByRole("button", { name: /at Loblaws/ })).toBeVisible();
    await expectAccessible(page, "a list with prices");
    await expectNoSidewaysScroll(page, "a list with prices");
    await page.getByRole("button", { name: /at Loblaws/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "what each store asks");

    const look = (price: number, product: string) =>
      client.rpc("save_price_check", {
        p_alert_id: alert.data!,
        p_city: "Ottawa, ON",
        p_offer: { currency_code: "CAD", store: "Loblaws", product, price, value: price, value_unit: "each" },
      });
    const alert = await client.rpc("add_price_alert", {
      p_household_id: householdId,
      p_name: "Rice".repeat(20),
    });
    await look(10, "Rice");
    expect((await look(7, "Unbelievably-Long-Grain-Himalayan-Basmati-".repeat(4))).data).toBe(true);
    await page.goto("/shopping/price-alerts");
    await expect(page.getByText("30% cheaper since", { exact: false })).toBeVisible();
    await expectAccessible(page, "price alerts");
    await expectNoSidewaysScroll(page, "price alerts");
  });

  test(`adding groceries is accessible in ${colorScheme}`, async ({ page }) => {
    test.slow();
    await enterFullKitchen(page, colorScheme);
    await page.goto("/inventory/scan");
    await page.getByLabel("Or type the number").fill("0068700011825");
    await page.getByLabel("Or type the number").press("Enter");
    await expect(page.getByLabel("What is it?")).toHaveValue("2% milk");
    await expect(page.getByRole("button", { name: /^Supercali/ })).toBeVisible();
    await expectAccessible(page, "a scanned product");
    await expectNoSidewaysScroll(page, "a scanned product");

    await page.goto("/inventory/receipts");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose a photo or PDF" }).click();
    await (await chooser).setFiles("tests/fixtures/receipt-photo.jpg");
    await expect(page.getByRole("heading", { name: "Check the receipt" })).toBeVisible({
      timeout: 25_000,
    });
    await expectNoSidewaysScroll(page, "checking a receipt");
    await page.getByRole("button", { name: "Edit Cheddar old" }).click();
    await page.getByRole("button", { name: /^Save and add/ }).click();
    await expect(page.getByText("Choose a place.").first()).toBeVisible();
    // Otherwise something scrolled halfway under the top bar counts as too small to tap.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectAccessible(page, "checking a receipt");
    await expectNoSidewaysScroll(page, "checking a receipt, with mistakes");

    await page.getByLabel(/^Put the \d+ items without a place in/).selectOption({ label: "Pantry" });
    await page.getByRole("button", { name: /^Save and add/ }).click();
    await expect(page.getByText("Not in the inventory").first()).toBeVisible();
    await expectAccessible(page, "a saved receipt");
    await expectNoSidewaysScroll(page, "a saved receipt");
  });

  test(`choosing what to eat is accessible in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const person = await createPerson("Cleo Chooser");
    await createHousehold(person, "First Time Flat");
    await signIn(page, person);
    for (const path of ["/kitchen-assistant", "/meal-planner", "/dashboard", "/settings/food"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page, `${path} before choosing`);
      await expectNoSidewaysScroll(page, `${path} before choosing`);
    }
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
