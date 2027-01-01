import type { Page } from "@playwright/test";
import { addGroceries, chooseKitchen, createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

const main = (page: Page) => page.getByRole("main");

test("a week is planned, shopped for, cooked and undone", async ({ page }) => {
  test.slow();
  const owner = await createPerson("Paula Planner");
  const householdId = await createHousehold(owner, "Calendar Court");
  await Promise.all([
    addGroceries(owner, householdId, "Spinach", { quantity: 1, unit: "kg", daysLeft: 2 }),
    addGroceries(owner, householdId, "Paneer", { quantity: 400, unit: "g" }),
    addGroceries(owner, householdId, "Tofu", { quantity: 2 }),
    chooseKitchen(owner, householdId, "vegetarian"),
  ]);
  await signIn(page, owner);
  const spinach = async () => {
    await page.goto("/inventory?q=spinach");
    return main(page).getByRole("listitem").filter({ hasText: "Spinach" });
  };

  await test.step("A recipe becomes a favourite, and goes on the plan for today", async () => {
    await page.goto("/kitchen-assistant/recipes/c0000000-0000-4000-8000-000000000001");
    await main(page).getByRole("button", { name: "Favourite" }).click();
    await expect(main(page).getByRole("button", { name: "Favourite" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await main(page).getByRole("button", { name: "Plan this" }).click();
    const dialog = page.getByRole("dialog", { name: "Plan Palak paneer" });
    await dialog.getByLabel("Servings").fill("3");
    await dialog.getByRole("button", { name: "Add to plan" }).click();
    await expect(page.getByText("Palak paneer is on the plan")).toBeVisible();
    await page.goto("/kitchen-assistant?favourites=1&show=new");
    await expect(main(page).getByRole("button", { name: "Favourites" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  await test.step("The dashboard and the bell know about it", async () => {
    await page.goto("/dashboard");
    await expect(main(page).getByRole("link", { name: "Palak paneer" }).first()).toBeVisible();
    await page.getByRole("link", { name: /^Notifications, \d+ new/ }).click();
    await expect(main(page).getByText("Planned for today")).toBeVisible();
    await main(page).getByRole("button", { name: "Mark all as read" }).click();
    await expect(main(page).getByText("You've seen everything.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  });

  const meal = main(page).getByRole("button", { name: /^Palak paneer/ });
  await test.step("What it lacks goes on the shopping list", async () => {
    await openFromNavigation(page, "Meal planner");
    await expect(meal).toContainText("to buy");
    await main(page)
      .getByRole("button", { name: /^Add \d+ to list/ })
      .click();
    await expect(page.getByText(/^Added \d+ things to Groceries/)).toBeVisible();
    await expect(main(page).getByText("On a list already").first()).toBeVisible();
  });

  await test.step("A meal without a recipe can be added, changed, and taken back", async () => {
    await main(page)
      .getByRole("button", { name: /^Add (a meal|lunch) on / })
      .filter({ visible: true })
      .last()
      .click();
    const add = page.getByRole("dialog", { name: "Add a meal" });
    await add.getByRole("button", { name: "Add to plan" }).click();
    await expect(add.getByText("Enter what you'll eat.")).toBeVisible();
    await add.getByLabel("What to eat").fill("Leftovers");
    await add.getByRole("button", { name: "Add to plan" }).click();
    await expect(add).toBeHidden();
    await main(page)
      .getByRole("button", { name: /^Leftovers/ })
      .click();
    const edit = page.getByRole("dialog", { name: "Leftovers" });
    await edit.getByLabel("Servings").fill("1");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(edit).toBeHidden();
    await expect(main(page).getByRole("button", { name: /^Leftovers/ })).toContainText("1 serving");
    await main(page)
      .getByRole("button", { name: /^Leftovers/ })
      .click();
    await edit.getByRole("button", { name: "Remove from plan" }).click();
    await expect(main(page).getByRole("button", { name: /^Leftovers/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(main(page).getByRole("button", { name: /^Leftovers/ })).toBeVisible();
  });

  await test.step("Cooking takes out what someone confirms, and can be undone", async () => {
    await meal.click();
    await page.getByRole("link", { name: "Mark as cooked" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Palak paneer" })).toBeVisible();
    await expect(page.getByLabel("Used: Spinach")).toHaveValue("300");
    await page.getByLabel("Used: Spinach").fill("5000");
    await page.getByRole("button", { name: "Take these out and mark as cooked" }).click();
    await expect(main(page).getByText("There isn't that much left.", { exact: false })).toBeVisible();
    await page.getByLabel("Used: Spinach").fill("250");
    await page.getByRole("button", { name: "Take these out and mark as cooked" }).click();
    await expect(meal).toContainText("Cooked");
    await expect(await spinach()).toContainText("0.75 kg");

    await page.goto("/meal-planner");
    await meal.click();
    await page.getByRole("button", { name: "It wasn't cooked" }).click();
    await expect(meal).not.toContainText("Cooked");
    await expect(await spinach()).toContainText("1 kg");
  });

  await test.step("Next week is filled with suggestions, after a look at them", async () => {
    await page.goto("/meal-planner");
    await main(page).getByRole("link", { name: "Week after" }).click();
    await expect(page).toHaveURL(/week=/);
    await expect(main(page).getByText("Nothing planned yet.", { exact: false })).toBeVisible();
    await main(page).getByRole("button", { name: "Suggest meals" }).click();
    const dialog = page.getByRole("dialog", { name: "Suggest meals" });
    await dialog.getByRole("button", { name: "Show suggestions" }).click();
    await dialog.getByRole("combobox").first().selectOption({ label: "Nothing" });
    await dialog.getByRole("button", { name: "Add 6 meals" }).click();
    await expect(page.getByText("6 meals are on the plan")).toBeVisible();
    await expect(main(page).getByRole("button", { name: /to buy|servings/ })).toHaveCount(6);
  });
});

test("everyone sees a change at once, and a viewer changes nothing", async ({ page, browser }) => {
  const [owner, viewer] = await Promise.all([createPerson("Olive Owner"), createPerson("Vera Viewer")]);
  const householdId = await createHousehold(owner, "Live Lane");
  await join(viewer, owner, householdId, "viewer");
  await signIn(page, viewer);
  const connected = page.waitForEvent("websocket");
  const joined = connected.then((socket) =>
    socket.waitForEvent("framereceived", {
      predicate: ({ payload }) => String(payload).includes('"status":"ok"'),
    }),
  );
  await page.goto("/meal-planner");
  await joined;
  await expect(main(page).getByRole("button")).toHaveCount(0);

  const context = await browser.newContext();
  const other = await context.newPage();
  await signIn(other, owner);
  await other.goto("/meal-planner");
  await main(other)
    .getByRole("button", { name: /^Add (a meal|dinner) on / })
    .filter({ visible: true })
    .last()
    .click();
  await other.getByLabel("What to eat").fill("Pizza night");
  await other.getByRole("button", { name: "Add to plan" }).click();
  await expect(main(page).getByText("Pizza night")).toBeVisible();
  await context.close();
});
