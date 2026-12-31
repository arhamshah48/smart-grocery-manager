import { createHousehold, createPerson, invite, join, newEmail } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

test("switches between households", async ({ page }) => {
  const person = await createPerson("Two Homes");
  await createHousehold(person, "City Flat");
  await createHousehold(person, "Lake Cabin");
  await signIn(page, person);

  const switcher = page.getByRole("button", { name: /^Household: / }).locator("visible=true");
  await expect(switcher).toHaveText("City Flat");
  await switcher.click();
  await page.getByRole("menuitem", { name: "Lake Cabin" }).click();
  await expect(switcher).toHaveText("Lake Cabin");
  await page.reload();
  await expect(switcher).toHaveText("Lake Cabin");
});

test("ignores a cookie that names someone else's household", async ({ page, context }) => {
  const [person, stranger] = await Promise.all([createPerson("Tamperer"), createPerson("Stranger")]);
  await createHousehold(person, "My Place");
  const foreignId = await createHousehold(stranger, "Not Yours");
  await signIn(page, person);
  await context.addCookies([{ name: "sgm-household", value: foreignId, url: "http://localhost:3000" }]);
  await page.goto("/household");
  await expect(page.getByRole("heading", { name: "My Place" })).toBeVisible();
  await expect(page.getByText("Not Yours")).toHaveCount(0);
});

test("refuses an invitation meant for someone else", async ({ page }) => {
  const [owner, other] = await Promise.all([createPerson("Inviter"), createPerson("Wrong Person")]);
  const householdId = await createHousehold(owner, "Guarded");
  const { token } = await invite(owner, householdId, newEmail("intended"), "member");
  await signIn(page, other);
  await page.goto(`/invite/${token}`);
  await expect(page.getByRole("heading", { name: "This invitation is for someone else" })).toBeVisible();
  await expect(page.getByText("Guarded")).toHaveCount(0);
  await page.goto("/invite/not-a-real-token");
  await expect(page.getByRole("heading", { name: "This invitation doesn't work" })).toBeVisible();
});

test("lets a member leave, but not the only owner", async ({ page }) => {
  const [owner, member] = await Promise.all([createPerson("Staying"), createPerson("Going")]);
  const householdId = await createHousehold(owner, "Shared Flat");
  await join(member, owner, householdId, "member");

  await signIn(page, member);
  await page.goto("/household");
  await page.getByRole("button", { name: "Leave household" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Leave household" }).click();
  await expect(page).toHaveURL("/households/new");

  await page.context().clearCookies();
  await signIn(page, owner);
  await page.goto("/household");
  await expect(page.getByText("Going left the household")).toBeVisible();
  await expect(
    page.getByText("You're the only owner, so you can't leave yet.", { exact: false }),
  ).toBeVisible();
});
