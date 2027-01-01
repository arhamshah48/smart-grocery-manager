import { defineConfig, devices } from "@playwright/test";

/** Runs against the production build and the local Supabase stack. See the README. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 3,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", actionTimeout: 7_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "node tests/support/product-catalogue.mjs",
      port: 4010,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "node tests/support/stand-in-ai.mjs",
      port: 4011,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "node tests/support/store-prices.mjs",
      port: 4012,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run build && npm run start",
      url: "http://localhost:3000/login",
      // Tests never ask the real catalogue, price service or AI. A server that is already running needs these too.
      env: {
        OPEN_FOOD_FACTS_URL: "http://localhost:4010",
        ANTHROPIC_API_KEY: "stand-in",
        ASSISTANT_URL: "http://localhost:4011",
        HUNTPRICE_URL: "http://localhost:4012",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
