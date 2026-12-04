import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests for Vansakhi. They run against the TEST environment only (a separate Supabase project), never the
 * real one: see TESTING.md. Each run first creates three test logins (admin, researcher, observer), then every
 * test runs at a laptop size and a phone size.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false, // tests share the test logins; one at a time keeps them independent
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // In GitHub, "github" also lists each failed test on the run's summary page, which anyone can read.
  reporter: process.env.CI
    ? [["list"], ["github"], ["./tests/e2e/summary-reporter.ts"], ["html", { open: "never", outputFolder: "playwright-report" }]]
    : [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /global\.setup\.ts/ },
    { name: "laptop", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"], testIgnore: /global\.setup\.ts/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, dependencies: ["setup"], testIgnore: /global\.setup\.ts/ },
  ],
  // In GitHub the app is built and started first (see .github/workflows/e2e.yml).
  webServer: process.env.E2E_START
    ? { command: "npm run start", url: "http://localhost:3000/login", timeout: 120_000, reuseExistingServer: false }
    : undefined,
});
