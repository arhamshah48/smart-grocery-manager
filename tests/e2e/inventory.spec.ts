import type { Page } from "@playwright/test";
import { addGroceries, createHousehold, createPerson, dateIn, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

const row = (page: Page, text: string | RegExp) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: text });
const toast = (page: Page, text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text });

/** Opens the menu for one item, which every screen size has. */
async function act(page: Page, item: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${item}` }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

test("groceries go in, get used, moved, thrown out and put back", async ({ page }) => {
  test.slow();
  const person = await createPerson("Nadia Haddad");
  await createHousehold(person, "Elm Street");
  await signIn(page, person);

  await test.step("The empty shelves say what to do", async () => {
    await openFromNavigation(page, "Inventory");
    await expect(page.getByRole("heading", { name: "Your shelves are empty" })).toBeVisible();
    await page.getByRole("link", { name: "Add groceries" }).click();
    await expect(page).toHaveURL("/inventory/new");
  });

  await test.step("She adds milk, and the form is ready for the next thing", async () => {
    await page.getByRole("button", { name: "Add to inventory" }).click();
    await expect(page.getByText("Enter what it is.")).toBeVisible();
    await page.getByLabel("What did you buy?").fill("Oat milk");
    await page.getByLabel("Amount").fill("1,5");
    await page.getByLabel("Unit").selectOption("l");
    await page.getByLabel("Category").selectOption({ label: "Beverages" });
    await page.getByLabel("Date", { exact: true }).fill(dateIn(1));
    await page.getByLabel("Brand").fill("Earth's Own");
    await page.getByLabel("Price in CAD").fill("4.99");
    await page.getByRole("button", { name: "Add to inventory" }).click();
    await expect(toast(page, "Added 1.5 L of Oat milk to Refrigerator")).toBeVisible();
    await expect(page.getByLabel("What did you buy?")).toHaveValue("");
    await expect(page.getByLabel("What did you buy?")).toBeFocused();
    await expect(page.getByLabel("Brand")).toHaveValue("");
  });

  await test.step("Typing a name she has used before fills in the rest", async () => {
    await page.getByLabel("What did you buy?").fill("oat MILK");
    await expect(page.getByText("You have 1.5 L.", { exact: false })).toBeVisible();
    await expect(page.getByLabel("Unit")).toHaveValue("l");
    await expect(page.getByLabel("Category")).toHaveCount(0);
    await page.getByLabel("Amount").fill("2");
    await page.getByLabel("Date", { exact: true }).fill(dateIn(20));
    await page.getByRole("button", { name: "Add to inventory" }).click();
    await expect(toast(page, "Added 2 L of")).toBeVisible();
  });

  await test.step("Each purchase keeps its own date, soonest first", async () => {
    await page.getByRole("link", { name: "Back to inventory" }).click();
    await expect(page.getByText("2 in stock")).toBeVisible();
    await expect(row(page, "Oat milk")).toHaveCount(2);
    await expect(row(page, "Oat milk").first()).toContainText("Tomorrow");
    await expect(row(page, "Oat milk").first()).toContainText("Earth's Own");
    await expect(row(page, "Oat milk").last()).toContainText("2 weeks");
  });

  await test.step("On the product's page she uses some, and changes her mind", async () => {
    await page.getByRole("link", { name: "Oat milk" }).first().click();
    await expect(page.getByRole("heading", { name: "Oat milk", level: 1 })).toBeVisible();
    await expect(page.getByText("3.5 L in stock", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Actions for Oat milk" }).first().click();
    await page.getByRole("menuitem", { name: "Use", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Use Oat milk" });
    await expect(dialog.getByLabel("Amount")).toBeFocused();
    await dialog.getByLabel("Amount").fill("2");
    await dialog.getByRole("button", { name: "Use", exact: true }).click();
    await expect(dialog.getByRole("alert")).toContainText("There isn't that much left");
    await dialog.getByLabel("Amount").fill("500");
    await dialog.getByLabel("Unit").selectOption("ml");
    await dialog.getByRole("button", { name: "Use", exact: true }).click();
    await expect(page.getByText("3 L in stock", { exact: false })).toBeVisible();
    await expect(page.getByText("used 0.5 L, leaving 1 L")).toBeVisible();
    await toast(page, "Used 500 mL of Oat milk").getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("3.5 L in stock", { exact: false })).toBeVisible();
    await expect(page.getByText("put back 0.5 L")).toBeVisible();
  });

  await test.step("She asks to be told when it runs low", async () => {
    await page.getByLabel("Running low below").fill("3");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Oat milk saved")).toBeVisible();
    await expect(page.getByText("Low below 3 L", { exact: false })).toBeVisible();
  });

  await test.step("She throws some out, moves the rest and fixes a wrong amount", async () => {
    await page.goto("/inventory");
    await page.getByRole("button", { name: "Actions for Oat milk" }).first().click();
    await page.getByRole("menuitem", { name: "Throw out", exact: true }).click();
    const discard = page.getByRole("dialog", { name: "Throw out Oat milk" });
    await expect(discard.getByLabel("Amount")).toHaveValue("1.5");
    await discard.getByRole("button", { name: "Throw out" }).click();
    await expect(row(page, "Oat milk")).toHaveCount(1);

    await act(page, "Oat milk, Refrigerator", "Move");
    const move = page.getByRole("dialog", { name: "Move Oat milk" });
    await move.getByLabel("Move to").selectOption({ label: "Pantry" });
    await move.getByRole("button", { name: "Move" }).click();
    await expect(page.getByRole("heading", { name: "Pantry" })).toBeVisible();

    await act(page, "Oat milk, Pantry", "Correct the amount");
    const correct = page.getByRole("dialog", { name: "Correct the amount of Oat milk" });
    await correct.getByLabel("What's really there").fill("1.75");
    await correct.getByRole("button", { name: "Save amount" }).click();
    await expect(row(page, "Oat milk")).toContainText("1.75 L");

    await act(page, "Oat milk, Pantry", "Edit details");
    const edit = page.getByRole("dialog", { name: "Edit Oat milk" });
    await edit.getByLabel("Kind of date").selectOption("expiry");
    await edit.getByLabel("Date", { exact: true }).fill(dateIn(-1));
    await edit.getByLabel("Notes").fill("Opened");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(row(page, "Oat milk")).toContainText("Expired");
    await expect(row(page, "Oat milk")).toContainText("Opened");
  });

  await test.step("The dashboard shows what needs her attention", async () => {
    await openFromNavigation(page, "Dashboard").catch(() => page.goto("/dashboard"));
    await expect(page).toHaveURL("/dashboard");
    await expect(row(page, "Oat milk").filter({ hasText: "Yesterday" })).toBeVisible();
    await expect(page.getByText("1.75 L left. Low below 3 L.")).toBeVisible();
    await expect(page.getByText("moved 2 L of Oat milk to Pantry")).toBeVisible();
  });

  await test.step("When it's all gone it can come off the list", async () => {
    await page.goto("/inventory");
    await act(page, "Oat milk, Pantry", "Use");
    await page.getByRole("button", { name: "Use all 1.75 L" }).click();
    await expect(page.getByRole("heading", { name: "None left" })).toBeVisible();
    await page.getByRole("link", { name: "Oat milk", exact: true }).click();
    await page.getByRole("button", { name: "Remove from the list" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect(page).toHaveURL("/inventory");
    await expect(page.getByRole("heading", { name: "Your shelves are empty" })).toBeVisible();
  });
});

test("adding more of something starts from what is known about it, once", async ({ page }) => {
  const person = await createPerson("Lena");
  const householdId = await createHousehold(person, "Ash Grove");
  const { productId } = await addGroceries(person, householdId, "Flour", {
    quantity: 2.5,
    unit: "kg",
    place: "Pantry",
  });
  await signIn(page, person);
  await page.goto(`/inventory/${productId}`);
  await page.getByRole("link", { name: "Add more" }).click();
  await expect(page.getByLabel("What did you buy?")).toHaveValue("Flour");
  await expect(page.getByLabel("Unit")).toHaveValue("kg");
  await expect(page.getByLabel("Where it goes")).toHaveText(/Pantry/);
  await page.getByLabel("Amount").fill("1");
  await page.getByRole("button", { name: "Add to inventory" }).dblclick();
  await expect(toast(page, "Added 1 kg of Flour to Pantry")).toBeVisible();

  await expect(page.getByLabel("What did you buy?")).toHaveValue("");
  await expect(page.getByLabel("Amount")).toHaveValue("1");
  await expect(page.getByLabel("Unit")).toHaveValue("item");
  await expect(page.getByLabel("Category")).toBeVisible();
  await page.goto(`/inventory/${productId}`);
  await expect(page.getByText("3.5 kg in stock", { exact: false })).toBeVisible();
});

test("something added by mistake can be removed, and the removal undone", async ({ page }) => {
  const person = await createPerson("Omar");
  const householdId = await createHousehold(person, "Oak Road");
  await addGroceries(person, householdId, "Eggs");
  await signIn(page, person);
  await page.goto("/inventory");
  await act(page, "Eggs, Refrigerator", "Remove, added by mistake");
  await expect(page.getByRole("heading", { name: "Your shelves are empty" })).toBeVisible();
  await toast(page, "Removed Eggs").getByRole("button", { name: "Undo" }).click();
  await expect(row(page, "Eggs")).toContainText("6 items");
});

test("search and filters work together, stay in the address and survive going back", async ({ page }) => {
  const person = await createPerson("Fatima");
  const householdId = await createHousehold(person, "Pine Court");
  await Promise.all([
    addGroceries(person, householdId, "Crème fraîche", { daysLeft: 1 }),
    addGroceries(person, householdId, "Cream cheese", { daysLeft: 90 }),
    addGroceries(person, householdId, "Ice cream", { daysLeft: 3, place: "Freezer" }),
    addGroceries(person, householdId, "100% juice"),
  ]);
  await signIn(page, person);
  await page.goto("/inventory");
  await expect(page.getByText("4 in stock")).toBeVisible();

  await page.getByLabel("Search groceries").fill("creme");
  await expect(page).toHaveURL("/inventory?q=creme");
  await expect(row(page, "Crème fraîche")).toBeVisible();
  await expect(page.getByText("1 match", { exact: true })).toBeVisible();

  await page.getByLabel("Search groceries").fill("%");
  await expect(row(page, "100% juice")).toBeVisible();
  await expect(page.getByText("1 match", { exact: true })).toBeVisible();

  await page.getByLabel("Search groceries").fill("cream");
  await expect(page.getByText("2 matches")).toBeVisible();
  await page.getByLabel("Show", { exact: true }).selectOption("soon");
  await expect(page).toHaveURL("/inventory?q=cream&show=soon");
  await expect(page.getByText("1 match", { exact: true })).toBeVisible();
  await expect(row(page, "Ice cream")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Search groceries")).toHaveValue("cream");
  await expect(page.getByLabel("Show", { exact: true })).toHaveValue("soon");
  await page.getByRole("link", { name: "Ice cream" }).click();
  await expect(page.getByRole("heading", { name: "Ice cream", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Search groceries")).toHaveValue("cream");
  await expect(row(page, "Ice cream")).toBeVisible();

  await page.getByLabel("Place").selectOption({ label: "Pantry" });
  await expect(page.getByText("Nothing matches.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page).toHaveURL("/inventory");
  await expect(page.getByLabel("Search groceries")).toHaveValue("");
  await expect(row(page, /Crème|Cream|cream|juice/)).toHaveCount(4);
});

test("viewers can look at everything and change nothing", async ({ page }) => {
  const [owner, viewer] = await Promise.all([createPerson("Keeper"), createPerson("Looker")]);
  const householdId = await createHousehold(owner, "Read Only");
  const { productId } = await addGroceries(owner, householdId, "Rice", { daysLeft: 2 });
  await join(viewer, owner, householdId, "viewer");
  await signIn(page, viewer);
  for (const path of ["/dashboard", "/inventory", `/inventory/${productId}`]) {
    await page.goto(path);
    await expect(page.getByText("6 items").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Use|Actions for|Save|Remove)/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Add/ })).toHaveCount(0);
  }
  await page.goto("/inventory/new");
  await expect(page.getByText("Viewers can't add groceries.", { exact: false })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.goto("/settings/groceries");
  await expect(page.getByText("An administrator can change these.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
});

test("another household's product doesn't exist as far as you can tell", async ({ page, consoleErrors }) => {
  const [person, stranger] = await Promise.all([createPerson("Curious"), createPerson("Neighbour")]);
  await createHousehold(person, "Here");
  const { productId } = await addGroceries(
    stranger,
    await createHousehold(stranger, "There"),
    "Secret sauce",
  );
  await signIn(page, person);
  for (const id of [productId, "not-an-id"]) {
    await page.goto(`/inventory/${id}`);
    await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
    await expect(page.getByText("Secret sauce")).toHaveCount(0);
  }
  await page.goto(`/inventory/new?product=${productId}`);
  await expect(page.getByLabel("What did you buy?")).toHaveValue("");
  consoleErrors.length = 0; // The browser logs the 404s itself.
});

test("administrators choose the places, categories and date warnings", async ({ page }) => {
  const person = await createPerson("Planner");
  const householdId = await createHousehold(person, "Cedar Lane");
  await addGroceries(person, householdId, "Cheddar", { daysLeft: 10 });
  await signIn(page, person);
  await page.goto("/settings/groceries");

  await page.getByLabel("New place").fill("Garage fridge");
  await page.getByRole("button", { name: "Add place" }).click();
  await expect(row(page, "Garage fridge")).toBeVisible();
  await page.getByLabel("New place").fill("garage FRIDGE");
  await page.getByRole("button", { name: "Add place" }).click();
  await expect(page.getByText("That name is already on the list.")).toBeVisible();

  await page.getByRole("button", { name: "Rename Garage fridge" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Basement fridge");
  await page.getByRole("dialog").getByRole("button", { name: "Save name" }).click();
  await expect(row(page, "Basement fridge")).toBeVisible();

  await page.getByRole("button", { name: "Remove Refrigerator" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("alertdialog").getByRole("alert")).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Remove Snacks" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(toast(page, "Snacks was removed")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(row(page, "Snacks")).toHaveCount(0);

  await page.getByLabel("Soon, in days").fill("2");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("This has to be more days than urgent.")).toBeVisible();
  await page.getByLabel("Soon, in days").fill("14");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(toast(page, "Date warnings saved")).toBeVisible();
  await page.goto("/inventory?show=soon");
  await expect(row(page, "Cheddar")).toBeVisible();
});
