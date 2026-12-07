const { defineConfig, devices } = require("@playwright/test");
const { baseURL, proxyFromEnv } = require("./helpers/config");

// Proxy (if any) comes from the environment — see helpers/config.js.
// When a proxy is in use the egress proxy intercepts TLS with its own CA,
// which Chromium does not trust, so HTTPS errors are ignored in that case
// only. On a machine without a proxy both settings stay off.
const proxy = proxyFromEnv();

module.exports = defineConfig({
  testDir: "./tests",
  globalSetup: require.resolve("./global-setup.js"),

  // The backend is a free-tier Render service shared by every test, and
  // tests create real data in the live Supabase project — run serially.
  fullyParallel: false,
  workers: 1,

  timeout: 60 * 1000,
  expect: { timeout: 10 * 1000 },
  retries: process.env.CI ? 1 : 0,

  reporter: [["list"]],

  use: {
    baseURL,
    ...(proxy ? { proxy, ignoreHTTPSErrors: true } : {}),
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      // The public menu is the customer-facing surface, so it gets the
      // mobile-viewport coverage. Auth/dashboard flows are desktop-only.
      testMatch: /public-menu\.spec\.js/,
    },
    // Firefox variants for proxied environments (e.g. this VM): the egress
    // proxy rejects Chromium's CONNECT (403) but accepts Firefox's, so the
    // suite can still run end-to-end here. On a normal machine Chromium is
    // the default; Firefox is only a fallback.
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1280, height: 720 },
      },
    },
    {
      name: "mobile-firefox",
      use: { ...devices["Pixel 7"], defaultBrowserType: "firefox" },
      testMatch: /public-menu\.spec\.js/,
    },
  ],
});
