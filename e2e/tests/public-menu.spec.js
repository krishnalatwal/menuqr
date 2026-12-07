const { test, expect } = require("@playwright/test");
const { apiURL, baseURL, proxyFromEnv } = require("../helpers/config");
const { getAccessToken, signUpNewOwner } = require("../helpers/auth");
const {
  seedPublicMenu,
  deleteCategoryViaApi,
} = require("../helpers/seed");

// browser.newPage() does not inherit the config's `use` options
// (baseURL, proxy), so the seeding page gets an explicit context built
// from the same values.
const proxy = proxyFromEnv();

test.describe("public menu", () => {
  let slug;
  let token;
  let seed;

  test.beforeAll(async ({ browser, request }) => {
    // Seed through the UI sign-up + the backend API (fast, deterministic).
    // The dashboard specs already cover the same creates through the UI.
    const seedContext = await browser.newContext({
      baseURL,
      ...(proxy ? { proxy, ignoreHTTPSErrors: true } : {}),
    });
    const seedPage = await seedContext.newPage();
    await signUpNewOwner(seedPage);
    token = await getAccessToken(seedPage);
    expect(token, "expected a Supabase access token after sign-up").toBeTruthy();
    seed = await seedPublicMenu(request, token);
    slug = seed.restaurant.slug;
    await seedContext.close();
  });

  test.afterAll(async ({ request }) => {
    // Remove the seeded menu so reruns and the live project stay clean.
    if (token && seed?.category?.id) {
      await deleteCategoryViaApi(request, token, seed.category.id);
    }
  });

  test("renders the restaurant, categories and dishes", async ({ page }) => {
    await page.goto(`/r/${slug}`);
    await expect(
      page.getByRole("heading", { name: seed.restaurant.name }),
    ).toBeVisible();
    await expect(page.getByText("1 Test Road")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Mains" }),
    ).toBeVisible();
    await expect(page.getByText("Paneer Tikka")).toBeVisible();
    await expect(page.getByText("Chicken Biryani")).toBeVisible();
    await expect(page.getByText("Dal Makhani")).toBeVisible();
    await expect(page.getByText("₹249")).toBeVisible();
    await expect(page.getByText("Bestseller")).toBeVisible();
  });

  test("search filters dishes by name", async ({ page }) => {
    await page.goto(`/r/${slug}`);
    await page
      .getByPlaceholder("Search dishes…")
      .fill("biryani");
    await expect(page.getByText("Chicken Biryani")).toBeVisible();
    await expect(page.getByText("Paneer Tikka")).toHaveCount(0);
    await expect(page.getByText("Dal Makhani")).toHaveCount(0);

    await page.getByPlaceholder("Search dishes…").fill("no-such-dish");
    await expect(
      page.getByText("No dishes match that search."),
    ).toBeVisible();
  });

  test("veg-only filter hides the non-veg dish", async ({ page }) => {
    await page.goto(`/r/${slug}`);
    await page.getByLabel("Veg only").check();
    await expect(page.getByText("Paneer Tikka")).toBeVisible();
    await expect(page.getByText("Dal Makhani")).toBeVisible();
    await expect(page.getByText("Chicken Biryani")).toHaveCount(0);
    await page.getByLabel("Veg only").uncheck();
    await expect(page.getByText("Chicken Biryani")).toBeVisible();
  });

  test("sold-out dish shows its sold-out state", async ({ page }) => {
    await page.goto(`/r/${slug}`);
    await expect(page.getByText("Sold out right now")).toBeVisible();
    // The sold-out dish is still listed (dimmed), not removed.
    await expect(page.getByText("Dal Makhani")).toBeVisible();
  });

  test("clicking a dish expands it and shows the description", async ({
    page,
  }) => {
    await page.goto(`/r/${slug}`);
    await page.getByText("Paneer Tikka").click();
    await expect(
      page.getByText("Char-grilled cottage cheese, mint chutney"),
    ).toBeVisible();
  });

  test("unknown slug shows a not-found state", async ({ page }) => {
    await page.goto("/r/no-such-slug-xyz");
    await expect(
      page.getByText("The link may be wrong, or the restaurant may have removed its menu."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "← Back to MenuQR" }),
    ).toBeVisible();
  });

  test("QR endpoint returns a PNG", async ({ request }) => {
    const res = await request.get(`${apiURL}/api/r/${slug}/qr`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
    expect((await res.body()).length).toBeGreaterThan(1000);
  });
});
