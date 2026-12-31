import { emailedLink, newEmail, PASSWORD } from "../support/local-supabase";
import { expect, openFromNavigation, test } from "./fixtures";

test("two people sign up, share a household and manage it", async ({ page, browser }) => {
  test.slow();
  const maya = newEmail("maya");
  const theo = newEmail("theo");

  await test.step("Maya creates an account and confirms her email", async () => {
    await page.goto("/");
    await expect(page).toHaveURL("/login");
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.getByLabel("Your name").fill("Maya Lindqvist");
    await page.getByLabel("Email").fill(maya);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await page.goto(await emailedLink(maya));
  });

  await test.step("She sets up a household", async () => {
    await expect(page).toHaveURL("/households/new");
    await page.getByRole("button", { name: "Create household" }).click();
    await expect(page.getByText("Enter a name for the household.")).toBeVisible();
    await page.getByLabel("Household name").fill("Birch House");
    await page.getByLabel("Time zone").selectOption("America/Vancouver");
    await page.getByRole("button", { name: "Create household" }).click();
    await expect(page).toHaveURL("/dashboard");
    await expect(page.getByText("Maya Lindqvist created the household")).toBeVisible();
    await expect(page.getByText("You're the only one here.", { exact: false })).toBeVisible();
  });

  let link = "";
  await test.step("She invites Theo", async () => {
    await openFromNavigation(page, "Household");
    await page.getByRole("button", { name: "Invite someone" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Their email").fill(theo.toUpperCase());
    await dialog.getByLabel("Role").selectOption("viewer");
    await dialog.getByRole("button", { name: "Create invitation link" }).click();
    link = await dialog.getByLabel("Invitation link").inputValue();
    expect(link).toMatch(/^http:\/\/localhost:3000\/invite\/[0-9a-f]{64}$/);
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText(theo, { exact: true })).toBeVisible();
  });

  const theosContext = await browser.newContext();
  const theosPage = await theosContext.newPage();
  await test.step("Theo opens the link, signs up and joins", async () => {
    await theosPage.goto(link);
    await expect(theosPage.getByRole("heading", { name: "Sign in to join a household" })).toBeVisible();
    await theosPage.getByRole("link", { name: "Create an account" }).click();
    await theosPage.getByLabel("Your name").fill("Theo Okafor");
    await theosPage.getByLabel("Email").fill(theo);
    await theosPage.getByLabel("Password").fill(PASSWORD);
    await theosPage.getByRole("button", { name: "Create account" }).click();
    await expect(theosPage.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await theosPage.goto(await emailedLink(theo));
    await expect(theosPage.getByRole("heading", { name: "Join Birch House" })).toBeVisible();
    await expect(
      theosPage.getByText("Maya Lindqvist invited you as a viewer.", { exact: false }),
    ).toBeVisible();
    await theosPage.getByRole("button", { name: "Join Birch House" }).click();
    await expect(theosPage).toHaveURL("/dashboard");
    await expect(theosPage.getByText("Theo Okafor joined as a viewer")).toBeVisible();
  });

  await test.step("Theo can look but not change anything", async () => {
    await theosPage.goto("/household");
    await expect(theosPage.getByRole("button", { name: "Invite someone" })).toHaveCount(0);
    await expect(theosPage.getByRole("combobox")).toHaveCount(0);
    await theosPage.goto("/settings/household");
    await expect(theosPage.getByText("An administrator can change these.")).toBeVisible();
    await expect(theosPage.getByText("Pacific", { exact: false })).toBeVisible();
    await expect(theosPage.getByRole("textbox")).toHaveCount(0);
  });

  await test.step("Maya makes him an administrator", async () => {
    await page.reload();
    await page.getByRole("combobox", { name: "Role of Theo Okafor" }).selectOption("administrator");
    await expect(page.getByText("Theo Okafor is now an administrator")).toBeVisible();
    await theosPage.goto("/household");
    await expect(theosPage.getByRole("button", { name: "Invite someone" })).toBeVisible();
  });

  await test.step("Theo renames the household, and Maya sees it", async () => {
    await theosPage.goto("/settings/household");
    await expect(theosPage.getByRole("button", { name: "Delete household" })).toHaveCount(0);
    await theosPage.getByLabel("Household name").fill("Birch Cottage");
    await theosPage.getByRole("button", { name: "Save changes" }).click();
    await expect(theosPage.getByText("Household settings saved")).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByText("Theo Okafor changed the household's name")).toBeVisible();
    await expect(page.getByText("Birch Cottage").locator("visible=true").first()).toBeVisible();
  });

  await test.step("Maya removes Theo, who loses access straight away", async () => {
    await openFromNavigation(page, "Household");
    await page.getByRole("button", { name: "Remove Theo Okafor" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Theo Okafor was removed")).toBeVisible();
    await theosPage.goto("/dashboard");
    await expect(theosPage).toHaveURL("/households/new");
  });

  await test.step("Maya deletes the household", async () => {
    await page.goto("/settings/household");
    await page.getByRole("button", { name: "Delete household" }).click();
    const dialog = page.getByRole("alertdialog");
    const confirm = dialog.getByRole("button", { name: "Delete household" });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill("Birch Cottage");
    await confirm.click();
    await expect(page).toHaveURL("/households/new");
  });

  await theosContext.close();
});
