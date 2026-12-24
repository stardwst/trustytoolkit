import { defineConfig, devices } from "@playwright/test"

const port = 4322
const ci = Boolean(process.env.CI)

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  // Without a graphics card, a page in WebKit keeps several cores busy. With more at a time, tests run
  // into their limits, and nothing else on the machine gets its turn.
  workers: ci ? 2 : 4,
  reporter: ci ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        launchOptions: {
          firefoxUserPrefs: {
            // Colors as people see them: Playwright turns color profiles off, Firefox has them on.
            "gfx.color_management.mode": 2,
            // Firefox saves a WebP and also shows it in a new tab, which Playwright takes for no download.
            "browser.download.viewableInternally.enabledTypes": "",
          },
        },
      },
    },
    { name: "safari", use: { ...devices["Desktop Safari"] } },
    // WebKit is the slowest on GitHub, so what doesn't depend on the screen runs in it only once.
    { name: "iphone", use: { ...devices["iPhone 15"] }, grepInvert: /@any-screen/ },
  ],
  // The production build in the Workers runtime, with its routing, headers and API.
  webServer: {
    command: `wrangler dev --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
