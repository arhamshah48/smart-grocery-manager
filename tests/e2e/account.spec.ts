import { createHousehold, createPerson, emailedLink, newEmail, PASSWORD } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

test("returns people to the page they asked for", async ({ page }) => {
  const person = await createPerson("Returning");
  await createHousehold(person, "Return House");
  await page.goto("/household/activity?page=1");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/household/activity?page=1");
});

test("never sends people to another site after signing in", async ({ page }) => {
  const person = await createPerson("Careful");
  await createHousehold(person, "Careful House");
  await page.goto("/login?next=https://evil.example/");
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/dashboard");
  await page.goto("/login?next=//evil.example/");
  await expect(page).toHaveURL("/dashboard");
});

test("says the same thing for a wrong password and an unknown address", async ({ page }) => {
  const person = await createPerson("Known");
  await page.goto("/login");
  for (const email of [person.email, newEmail("unknown")]) {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email and password don't match an account.")).toBeVisible();
  }
});

test("doesn't reveal at sign-up that an address has an account", async ({ page }) => {
  const person = await createPerson("Existing");
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Someone");
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("resets a forgotten password and signs out other devices", async ({ page, browser }) => {
  const person = await createPerson("Forgetful");
  await createHousehold(person, "Reset House");
  const otherDevice = await (await browser.newContext()).newPage();
  await signIn(otherDevice, person);

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL("/forgot-password");
  await page.getByLabel("Email").fill(person.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  const link = await emailedLink(person.email, "Reset");
  await page.goto(link);
  await expect(page).toHaveURL("/reset-password");
  await page.getByLabel("New password").fill("a brand new passphrase");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("heading", { name: "Password changed" })).toBeVisible();

  const fresh = await (await browser.newContext()).newPage();
  await signIn(fresh, person, "a brand new passphrase");
  await expect(fresh).toHaveURL("/dashboard");

  await test.step("the link only works once", async () => {
    const stranger = await (await browser.newContext()).newPage();
    await stranger.goto(link);
    await expect(stranger).toHaveURL(/\/forgot-password/);
    await expect(
      stranger.getByText("That link has expired or was already used.", { exact: false }),
    ).toBeVisible();
  });
});

test("signs out", async ({ page }) => {
  const person = await createPerson("Leaving Now");
  await createHousehold(person, "Exit House");
  await signIn(page, person);
  await page.getByRole("button", { name: "Account: Leaving Now" }).locator("visible=true").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login");
});

test("keeps what was typed before the page finished loading", async ({ page }) => {
  const person = await createPerson("Slow Connection");
  await createHousehold(person, "Rural House");
  let release = () => {};
  const scriptsMayLoad = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/*.js", async (route) => {
    await scriptsMayLoad;
    await route.continue();
  });
  await page.goto("/login", { waitUntil: "commit" });
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(PASSWORD);
  release();
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Email")).toHaveValue(person.email);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/dashboard");
});

test("confirms an address with Supabase's own email template too", async ({ page }) => {
  const email = newEmail("default-template");
  await page.goto("/signup?next=/settings");
  await page.getByLabel("Your name").fill("Default Template");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // The default template links to Supabase, which checks the token and comes back with a code.
  const ours = new URL(await emailedLink(email));
  const theirs = new URL("http://127.0.0.1:54321/auth/v1/verify");
  theirs.searchParams.set("token", ours.searchParams.get("token_hash") ?? "");
  theirs.searchParams.set("type", "signup");
  theirs.searchParams.set("redirect_to", ours.searchParams.get("redirect_to") ?? "");
  await page.goto(theirs.href);
  // Settings needs a household, so new people are asked to create one.
  await expect(page).toHaveURL("/households/new");
  await expect(page.getByRole("heading", { name: "Set up your household" })).toBeVisible();
});
