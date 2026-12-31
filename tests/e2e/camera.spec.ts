import { filmBarcode } from "../support/barcode-video";
import { createHousehold, createPerson } from "../support/local-supabase";
import { expect, signIn, test } from "./fixtures";

const film = filmBarcode("4006381333931");
test.use({
  // The small headless browser the other tests use has no camera support.
  channel: "chromium",
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${film}`],
  },
});

test("the camera reads a barcode, then waits for the next one", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  const person = await createPerson("Cam Era");
  await createHousehold(person, "Lens Lane");
  await signIn(page, person);
  await page.goto("/inventory/scan");

  await page.getByRole("button", { name: "Start the camera" }).click();
  await expect(page.getByText("4006381333931")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("What is it?")).toHaveValue("Roasted seaweed");
  await expect(page.locator("video")).toHaveCount(0);

  await page.getByRole("button", { name: "Add to inventory" }).click();
  await expect(page.getByText("Added 1 item of Roasted seaweed to Refrigerator")).toBeVisible();
  // It starts again by itself, and this time the household knows it.
  await expect(page.getByText("Your household has added this before", { exact: false })).toBeVisible({
    timeout: 15_000,
  });
});

test("says how to go on when the camera isn't allowed", async ({ page }) => {
  const person = await createPerson("Priva Tea");
  await createHousehold(person, "Curtain Close");
  await signIn(page, person);
  await page.goto("/inventory/scan");
  await page.getByRole("button", { name: "Start the camera" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "isn't allowed to use the camera" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try the camera again" })).toBeVisible();
  await expect(page.getByLabel("Or type the number")).toBeEditable();
});
