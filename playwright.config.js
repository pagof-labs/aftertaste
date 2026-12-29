import { defineConfig, devices } from "@playwright/test";

const URL = "http://localhost:5500";

// Live Server ignores the files in node_modules. Anywhere else, also in a folder whose name starts with a dot, each run
// would reload the pages which are open in the browser of the developer
const OUTPUT = "node_modules/.cache/playwright";

export default defineConfig({
  testDir: "tests/web",
  outputDir: `${OUTPUT}/results`,
  reporter: [["list"], ["html", { outputFolder: `${OUTPUT}/report`, open: "never" }]],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 30_000,
  expect: { timeout: 10_000 }, // the header of a story is printed slowly
  use: {
    baseURL: URL,
    actionTimeout: 10_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1400, height: 900 } } }],
  // Uses the server which is already running, e.g. Live Server, and starts one only if there is none
  webServer: {
    command: "npx vite preview --outDir . --host localhost --port 5500 --strictPort",
    url: `${URL}/builder.html`,
    reuseExistingServer: true,
  },
});
