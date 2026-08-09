import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

/**
 * End-to-end tests for the web app.
 *
 * Lives here, not in `apps/api`, which is where the Payload starter left a
 * `playwright.config.ts` pointed at *this* app's port from inside that package.
 * It asserted "Welcome to your new project" and would have failed the moment
 * anyone ran it — a suite in the wrong package is a suite nobody notices rotting.
 *
 * **Deliberately few specs.** The safety net is `apps/api`'s 284 integration
 * tests; these cover the handful of journeys that only exist once the browser,
 * the proxy, the panel and the published page are all in play. Exhaustive UI
 * coverage in Playwright gets brittle faster than it catches anything.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Serial by default: the specs share one seeded invitation and one guest list,
  // and a parallel RSVP spec racing the panel spec would assert on a moving
  // target. These are journeys, not units — there are five of them.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "line" : "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "on-first-retry",
    // Signed in as the seeded fixture user. `global-setup` obtains the cookie
    // over the API rather than by driving the login form: logging in is its own
    // journey, tested once, and paying for it in every spec would add seconds per
    // test and make every guest failure look like an auth failure.
    storageState: "./tests/e2e/.auth/user.json",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  // Both servers, because a published invitation is rendered by the web app from
  // data the API serves — a run against only one of them tests nothing.
  webServer: [
    {
      command: "pnpm --filter api dev",
      url: "http://localhost:3001/api/plans/public",
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      cwd: "../..",
    },
    {
      command: "pnpm --filter web dev",
      url: "http://localhost:3000/welcome",
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      cwd: "../..",
    },
  ],
});
