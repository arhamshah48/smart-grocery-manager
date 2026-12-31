import type { Page } from "@playwright/test";
import { addGroceries, createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

const main = (page: Page) => page.getByRole("main");
const row = (page: Page, text: string) => main(page).getByRole("listitem").filter({ hasText: text });

async function write(page: Page, text: string) {
  await page.getByLabel("What do you need?").fill(text);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("What do you need?")).toHaveValue("");
}

/** The tick shows at once. This waits until it is saved as well. */
async function tick(page: Page, name: string) {
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await main(page).getByRole("checkbox", { name }).check();
  await saved;
}

test("a shopping trip, from the list to the shelf and the budget", async ({ page, browser }) => {
  test.slow();
  const [owner, partner] = await Promise.all([createPerson("Lisa List"), createPerson("Pat Partner")]);
  const householdId = await createHousehold(owner, "Basket Bay");
  await Promise.all([
    join(partner, owner, householdId, "member"),
    addGroceries(owner, householdId, "Tomatoes", { quantity: 4 }),
  ]);
  await signIn(page, owner);

  await test.step("Several things are written down at once", async () => {
    await openFromNavigation(page, "Shopping");
    await expect(page.getByText("Nothing on this list.", { exact: false })).toBeVisible();
    await write(page, "tomato, 2 kg apples, dish soap");
    await expect(main(page).getByRole("checkbox")).toHaveCount(3);
    // The household's own name for it.
    await expect(row(page, "Tomatoes")).toBeVisible();
    await expect(row(page, "Apples")).toContainText("2 kg");
  });

  await test.step("Something can be corrected, removed and put back", async () => {
    await page.getByRole("button", { name: "Edit Apples" }).click();
    await page.getByRole("dialog").getByLabel("Note").fill("Green ones");
    await page.getByRole("dialog").getByLabel("Category").selectOption({ label: "Fruits" });
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(row(page, "Green ones")).toBeVisible();
    await expect(main(page).getByRole("heading", { name: "Fruits" })).toBeVisible();

    await page.getByRole("button", { name: "Edit Dish soap" }).click();
    await page.getByRole("button", { name: "Take off the list" }).click();
    await expect(main(page).getByRole("checkbox")).toHaveCount(2);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(main(page).getByRole("checkbox")).toHaveCount(3);
  });

  await test.step("Someone else ticks things off in the store", async () => {
    const context = await browser.newContext();
    const store = await context.newPage();
    await signIn(store, partner);
    await store.goto("/shopping");
    await tick(store, "Tomatoes");
    await tick(store, "Apples");
    await tick(store, "Dish soap");
    await expect(store.getByText("Nothing left to buy")).toBeVisible();
    await context.close();
    await page.reload();
    await expect(row(page, "Tomatoes")).toContainText("Ticked off by Pat Partner");
  });

  await test.step("Putting it away adds the groceries and records what was paid", async () => {
    await page.getByRole("link", { name: "Put away" }).click();
    const line = (name: string) =>
      page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(line("Tomatoes").getByLabel("Where it goes")).toHaveValue(/./);
    await line("Dish soap").getByLabel("What to do").selectOption({ label: "Just take it off the list" });
    await page.getByRole("button", { name: "Put away 2 items" }).click();
    await expect(line("Apples").getByText("Choose a place.")).toBeVisible();
    await line("Apples").getByLabel("Where it goes").selectOption({ label: "Pantry" });
    await page.getByLabel("Store").fill("Corner Shop");
    await page.getByLabel("Total in CAD").fill("18.40");
    await page.getByRole("button", { name: "Put away 2 items" }).click();
    await expect(page.getByText("2 items put away")).toBeVisible();
    await expect(page.getByText("Nothing on this list.", { exact: false })).toBeVisible();
    // Bought before, so easy to put on the list again.
    await expect(page.getByRole("button", { name: "Add Dish soap" })).toBeVisible();
  });

  await test.step("It is all where it belongs", async () => {
    await page.goto("/inventory");
    await expect(page.getByText("3 in stock")).toBeVisible();
    await expect(row(page, "Apples")).toContainText("2 kg");
    await page.goto("/expenses");
    await expect(row(page, "Corner Shop").first()).toContainText("$18.40");
    await page.getByRole("link", { name: /^Corner Shop/ }).click();
    await expect(page.getByText("from a shopping list by Lisa List", { exact: false })).toBeVisible();
    await expect(row(page, "Dish soap")).toBeVisible();
    await page.goto("/household/activity");
    await expect(page.getByText("from the shopping list Groceries", { exact: false })).toBeVisible();
  });
});

test("several lists, and adding what runs low to one of them", async ({ page }) => {
  const person = await createPerson("Moe Lists");
  const householdId = await createHousehold(person, "Two Towns");
  const { productId } = await addGroceries(person, householdId, "Coffee", { quantity: 1 });
  const { error } = await person.client
    .from("products")
    .select("id, category_id")
    .eq("id", productId)
    .single()
    .then(({ data }) =>
      person.client.rpc("update_product", {
        p_product_id: productId,
        p_name: "Coffee",
        p_category_id: data!.category_id,
        p_default_unit: "item",
        p_low_stock_quantity: 3,
      }),
    );
  expect(error).toBeNull();
  await signIn(page, person);

  await page.goto("/shopping/lists");
  await page.getByLabel("New list").fill("Hardware store");
  await page.getByRole("button", { name: "Add list" }).click();
  await expect(page.getByRole("link", { name: "Hardware store" })).toBeVisible();

  await page.goto("/inventory?show=low");
  await page.getByRole("button", { name: "Add Coffee to list" }).click();
  await page.getByRole("menuitem", { name: "Hardware store" }).click();
  await page.getByRole("link", { name: "Coffee is on Hardware store" }).click();
  await expect(page.getByRole("checkbox", { name: "Coffee" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(row(page, "1 to buy")).toContainText("Hardware store");
  await page.goto("/shopping/lists");
  await row(page, "Hardware store")
    .getByRole("button", { name: /^Remove/ })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /^Remove/ })
    .click();
  await expect(page.getByRole("link", { name: "Hardware store" })).toHaveCount(0);
});

test("a receipt doesn't add what was already put away", async ({ page }) => {
  test.slow();
  const person = await createPerson("Una Once");
  const householdId = await createHousehold(person, "Only Once");
  await addGroceries(person, householdId, "Sourdough loaf", { quantity: 1, place: "Pantry" });
  await signIn(page, person);
  await page.goto("/shopping");
  await write(page, "Sourdough loaf");
  await tick(page, "Sourdough loaf");
  await page.getByRole("link", { name: "Put away" }).click();
  // The date on the receipt in the fixture.
  await page.getByLabel("Bought on").fill("2026-12-28");
  const choice = page.getByLabel("What to do");
  if ((await choice.inputValue()) === "") await choice.selectOption({ label: "Add to inventory" });
  await page.getByRole("button", { name: "Put away 1 item" }).click();
  await expect(page.getByText("1 item put away")).toBeVisible();

  await page.goto("/inventory/receipts");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose a photo or PDF" }).click();
  await (await chooser).setFiles("tests/fixtures/receipt-photo.jpg");
  await expect(page.getByRole("heading", { name: "Check the receipt" })).toBeVisible({ timeout: 25_000 });
  const bread = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: "Sourdough loaf", exact: true }) });
  await expect(bread.getByLabel("What to do")).toHaveValue("");
});

test("viewers read lists but can't change them", async ({ page }) => {
  const [owner, viewer] = await Promise.all([createPerson("Ona Owner"), createPerson("Vic Viewer")]);
  const householdId = await createHousehold(owner, "Look Lane");
  await join(viewer, owner, householdId, "viewer");
  const list = await owner.client
    .from("shopping_lists")
    .select("id")
    .eq("household_id", householdId)
    .single();
  await owner.client.rpc("add_shopping_items", {
    p_list_id: list.data!.id,
    p_items: [{ id: crypto.randomUUID(), name: "Plums" }],
  });
  await signIn(page, viewer);
  await page.goto("/shopping");
  await expect(row(page, "Plums")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByLabel("What do you need?")).toHaveCount(0);
  await page.goto(`/shopping/${list.data!.id}/put-away`);
  await expect(page.getByRole("button", { name: /Put away/ })).toHaveCount(0);
  // Viewers don't see money, unless an owner says so.
  await page.goto("/expenses/new");
  await expect(page.getByLabel("Total in CAD")).toHaveCount(0);
});
