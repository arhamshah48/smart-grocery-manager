import { test as base, expect, type Page } from "@playwright/test";
import { PASSWORD, type TestPerson } from "../support/local-supabase";

/** Fails any test whose page logs an error or breaks the Content Security Policy. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ context }, provide) => {
      const errors: string[] = [];
      context.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      context.on("weberror", (error) => errors.push(String(error.error())));
      await provide(errors);
      expect(errors, "errors in the browser console").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function signIn(page: Page, { email }: Pick<TestPerson, "email">, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
}

/** Uses whichever navigation this screen size shows. */
export async function openFromNavigation(page: Page, name: string) {
  const navigation = page.getByRole("navigation", { name: "Main" });
  const link = navigation.getByRole("link", { name: new RegExp(`^${name}`) });
  if (await link.isVisible()) return link.click();
  await navigation.getByRole("button", { name: "More" }).click();
  await page
    .getByRole("dialog", { name: "More" })
    .getByRole("link", { name: new RegExp(`^${name}`) })
    .click();
}
