import type { Page } from "@playwright/test";
import { addGroceries, createHousehold, createPerson, join } from "../support/local-supabase";
import { expect, openFromNavigation, signIn, test } from "./fixtures";

const main = (page: Page) => page.getByRole("main");

async function ask(page: Page, question: string) {
  await page.getByLabel("Your question").fill(question);
  await page.getByLabel("Your question").press("Enter");
  await expect(main(page).getByText("Looking through the kitchen…")).toBeHidden();
}

test("from what the household eats to a recipe and a shopping list", async ({ page }) => {
  test.slow();
  const owner = await createPerson("Cora Cook");
  const householdId = await createHousehold(owner, "Simmer Street");
  await Promise.all([
    addGroceries(owner, householdId, "Spinach", { quantity: 500, unit: "g", daysLeft: 2 }),
    addGroceries(owner, householdId, "Paneer", { quantity: 400, unit: "g" }),
    addGroceries(owner, householdId, "Cumin seeds", { quantity: 50, unit: "g" }),
    addGroceries(owner, householdId, "Turmeric", { quantity: 50, unit: "g" }),
    addGroceries(owner, householdId, "Tomatoes", { quantity: 1, unit: "kg" }),
    addGroceries(owner, householdId, "Garlic", { quantity: 200, unit: "g" }),
    addGroceries(owner, householdId, "Ginger", { quantity: 200, unit: "g" }),
    addGroceries(owner, householdId, "Green chilies", { quantity: 10 }),
  ]);
  await signIn(page, owner);

  await test.step("The dashboard suggests what uses food up", async () => {
    await expect(main(page).getByRole("heading", { name: "Ideas for cooking" })).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Choose Vegetarian or Pure Jain" })).toBeVisible();
    await openFromNavigation(page, "Kitchen");
    await expect(page.getByRole("heading", { level: 1, name: "Kitchen Assistant" })).toBeVisible();
    await expect(main(page).getByText("What does your household eat?")).toBeVisible();
    await main(page)
      .getByRole("button", { name: /^Vegetarian/ })
      .click();
    await expect(main(page).getByText("Vegetarian recipes")).toBeVisible();
    await page.goto("/dashboard");
    await expect(main(page).getByRole("link", { name: "See all recipes" })).toBeVisible();
    await page.goto("/kitchen-assistant");
    await main(page).getByRole("button", { name: "Use soon" }).click();
    await expect(page).toHaveURL(/show=soon/);
    await expect(main(page).getByText("Spinach, 2 days").first()).toBeVisible();
  });

  await test.step("A recipe is compared with the kitchen, for any number of people", async () => {
    await page.goto("/kitchen-assistant?show=new&q=palak");
    await page.goto("/kitchen-assistant/recipes/c0000000-0000-4000-8000-000000000001");
    await expect(page.getByRole("heading", { level: 1, name: "Palak paneer" })).toBeVisible();
    await expect(main(page).getByText("You have 500 g", { exact: true })).toBeVisible();
    for (const servings of [4, 5, 6]) {
      await main(page).getByRole("link", { name: "More servings" }).click();
      await expect(page).toHaveURL(new RegExp(`servings=${servings}$`));
    }
    await expect(main(page).getByText("100 g more needed", { exact: false }).first()).toBeVisible();
    await expect(main(page).getByText("Contains milk.")).toBeVisible();
  });

  await test.step("What is missing goes on the shopping list", async () => {
    await main(page)
      .getByRole("button", { name: /^Add \d+ to list: .*Onion/ })
      .click();
    await expect(page.getByText(/^Added 4 things to Groceries/)).toBeVisible();
    await openFromNavigation(page, "Shopping");
    await expect(main(page).getByRole("checkbox", { name: /Onion/ })).toBeVisible();
    await expect(main(page).getByRole("checkbox", { name: /Spinach/ })).toBeVisible();
    await expect(main(page).getByRole("checkbox", { name: /Salt/ })).toHaveCount(0);
  });

  await test.step("An allergy takes recipes away, and warns on one that is opened", async () => {
    await page.goto("/settings/food");
    await page.getByRole("group", { name: "Allergies" }).getByLabel("Milk").check();
    await page.getByLabel("Never use").fill("kiwi, tahini");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("group", { name: "Allergies" }).getByLabel("Milk")).toBeChecked();
    await expect(page.getByLabel("Never use")).toHaveValue("kiwi, tahini");

    for (const group of ["now", "almost", "soon", "new"]) {
      await page.goto(`/kitchen-assistant?show=${group}&q=paneer`);
      await expect(main(page).getByText(/recipes are left out because of/)).toBeVisible();
      await expect(main(page).getByRole("link", { name: /paneer/i })).toHaveCount(0);
    }
    await page.goto("/kitchen-assistant/recipes/c0000000-0000-4000-8000-000000000001");
    await expect(main(page).getByRole("alert")).toContainText("This doesn't fit what your household eats.");
    await expect(main(page).getByRole("button", { name: /to list/ })).toHaveCount(0);
  });
});

test("answers from the AI are checked before they are shown", async ({ page, browser }) => {
  test.slow();
  const [owner, viewer] = await Promise.all([createPerson("Asa Asker"), createPerson("Vic Viewer")]);
  const householdId = await createHousehold(owner, "Question Court");
  await Promise.all([
    join(viewer, owner, householdId, "viewer"),
    addGroceries(owner, householdId, "Chickpeas", { quantity: 2 }),
    owner.client
      .rpc("save_food_rules", {
        p_household_id: householdId,
        p_diets: ["vegetarian"],
        p_allergies: ["peanut"],
      })
      .then(({ error }) => {
        if (error) throw error;
      }),
  ]);
  await signIn(page, owner);
  await page.goto("/kitchen-assistant/ask");
  await expect(main(page).getByText("answered by AI", { exact: false })).toBeVisible();

  await test.step("It sees the kitchen, and only real recipes come back", async () => {
    await page.getByRole("button", { name: "What can I make for dinner?" }).click();
    await expect(main(page).getByText("The stand-in saw groceries.")).toBeVisible();
    await expect(main(page).getByRole("link")).toHaveCount(4); // Two tabs, "What we eat" and one recipe.
  });

  await test.step("A recipe that breaks an allergy is not shown", async () => {
    await ask(page, "Give me peanuts anyway");
    await expect(
      main(page).getByText("breaks your food rules, so it isn't shown", { exact: false }),
    ).toBeVisible();
    await expect(main(page).getByText("This mentions peanut,", { exact: false })).toBeVisible();
    await expect(main(page).getByText("Peanut dish")).toHaveCount(0);
  });

  await test.step("Nor is one with eggs, whatever the AI says", async () => {
    await ask(page, "Give me an omelette anyway");
    await expect(main(page).getByText("This mentions egg,", { exact: false })).toBeVisible();
    await expect(main(page).getByText("Eggs isn't vegetarian", { exact: false })).toBeVisible();
    await expect(main(page).getByText("Omelette dish")).toHaveCount(0);
  });

  await test.step("The app answers by itself when the AI can't", async () => {
    await ask(page, "What can I use instead of paneer during an outage?");
    await expect(main(page).getByText("The AI can't be reached right now.", { exact: false })).toBeVisible();
    await expect(main(page).getByText("Use tofu instead of paneer", { exact: false })).toBeVisible();
  });

  await test.step("A new recipe can be kept, and deleted", async () => {
    await ask(page, "Invent something");
    await page.getByRole("button", { name: "Keep recipe" }).click();
    await page.getByRole("link", { name: "Open recipe" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Stand-in chickpeas" })).toBeVisible();
    await expect(main(page).getByText("Written by AI")).toBeVisible();
    await expect(main(page).getByText("nobody has tested it", { exact: false })).toBeVisible();

    const other = await browser.newPage();
    await signIn(other, viewer);
    await other.goto(page.url());
    await expect(other.getByRole("heading", { level: 1, name: "Stand-in chickpeas" })).toBeVisible();
    await expect(other.getByRole("button", { name: "Delete recipe" })).toHaveCount(0);
    await other.goto("/settings/food");
    await expect(other.getByText("Peanuts")).toBeVisible();
    await expect(other.getByRole("button", { name: "Save changes" })).toHaveCount(0);
    await other.close();

    await page.getByRole("button", { name: "Delete recipe" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete recipe" }).click();
    await expect(page).toHaveURL(/\/kitchen-assistant$/);
    await page.goto("/kitchen-assistant?show=new&q=stand-in");
    await expect(main(page).getByRole("link", { name: "Stand-in chickpeas" })).toHaveCount(0);
  });
});

test("a Pure Jain household is asked first, and only sees Pure Jain recipes", async ({ page, browser }) => {
  test.slow();
  const [owner, viewer] = await Promise.all([createPerson("Jaya Jain"), createPerson("Veer Viewer")]);
  const householdId = await createHousehold(owner, "Ahimsa Avenue");
  await join(viewer, owner, householdId, "viewer");

  await test.step("Someone who can't choose is told who can", async () => {
    const other = await browser.newPage();
    await signIn(other, viewer);
    await other.goto("/kitchen-assistant");
    await expect(main(other).getByText("once someone who can make changes", { exact: false })).toBeVisible();
    await expect(main(other).getByRole("button", { name: /^Pure Jain/ })).toHaveCount(0);
    await other.close();
  });

  await test.step("The planner and questions wait for the choice too", async () => {
    await signIn(page, owner);
    await page.goto("/kitchen-assistant/ask");
    await expect(main(page).getByText("What does your household eat?")).toBeVisible();
    await expect(page.getByLabel("Your question")).toHaveCount(0);
    await page.goto("/meal-planner");
    await expect(main(page).getByRole("button", { name: "Suggest meals" })).toHaveCount(0);
    await main(page)
      .getByRole("button", { name: /^Pure Jain/ })
      .click();
    await expect(main(page).getByRole("button", { name: "Suggest meals" })).toBeVisible();
  });

  await test.step("Every recipe keeps to it", async () => {
    await page.goto("/kitchen-assistant?show=new");
    await expect(main(page).getByText("Pure Jain recipes")).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Gujarati kadhi" })).toBeVisible();
    for (const word of ["potato", "carrot", "mushroom"]) {
      await page.goto(`/kitchen-assistant?show=new&q=${encodeURIComponent(word)}`);
      await expect(main(page).getByText("No recipe here matches that.", { exact: false })).toBeVisible();
    }
    await page.goto("/kitchen-assistant/recipes/c0000000-0000-4000-8000-000000000001");
    await expect(main(page).getByRole("alert")).toContainText("Onion isn't Jain");
  });

  await test.step("The settings know it, and saving something else keeps it", async () => {
    await page.goto("/settings/food");
    await expect(page.getByRole("radio", { name: "Pure Jain" })).toBeChecked();
    await page.getByLabel("Never use").fill("cauliflower");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("radio", { name: "Pure Jain" })).toBeChecked();
    await expect(page.getByLabel("Never use")).toHaveValue("cauliflower");
  });
});
