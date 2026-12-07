const { expect } = require("@playwright/test");
const { uniqueId } = require("./config");

/** Error box on the auth/dashboard pages (red background). */
const errorBox = (page) => page.locator(".bg-red-50").first();

/**
 * Sign up a brand-new owner through the UI.
 * Returns { email, password } once the restaurant setup form is showing.
 * Throws a clear error if sign-up fails (e.g. Supabase's email rate
 * limit) or if email confirmation is required (no session) instead of
 * landing on the dashboard.
 */
async function signUpNewOwner(page) {
  const stamp = uniqueId();
  const email = `e2e+${stamp}@menuqr.dev`;
  const password = `E2e-${stamp}-pw!`;

  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  // Either we land on the dashboard setup form (confirmation off), or the
  // app shows the "check your email" notice (confirmation on), or the
  // sign-up fails and the app shows the error (e.g. Supabase's email
  // rate limit: "email rate limit exceeded").
  const setupHeading = page.getByRole("heading", {
    name: "Set up your restaurant",
  });
  const notice = page.locator(".bg-green-50", {
    hasText: "Account created",
  });
  const error = errorBox(page);
  await expect(setupHeading.or(notice).or(error)).toBeVisible({
    timeout: 30_000,
  });

  if (await error.isVisible()) {
    const text = ((await error.textContent()) || "").trim();
    throw new Error(`Sign-up failed: ${text}`);
  }
  if (await notice.isVisible()) {
    throw new Error(
      "Sign-up succeeded but email confirmation is required before sign-in " +
        "(the app showed the confirmation notice). The dashboard specs need " +
        "confirmation off in Supabase Auth settings, or a pre-confirmed " +
        "account via MENUQR_TEST_EMAIL / MENUQR_TEST_PASSWORD.",
    );
  }
  await expect(setupHeading).toBeVisible();
  return { email, password };
}

/** Sign in through the UI; lands on the dashboard. */
async function signIn(page, email, password) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
}

/** Sign out via the header button; lands on the home page, logged out. */
async function signOut(page) {
  await page
    .getByRole("button", { name: "Sign out" })
    .click();
  await expect(page).toHaveURL(/\/$/, { timeout: 10_000 });
  await expect(
    page.getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
}

/**
 * Read the Supabase access token out of the browser's localStorage.
 * supabase-js stores the session under a `sb-<project-ref>-auth-token` key.
 */
async function getAccessToken(page) {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find(
      (k) => k.startsWith("sb-") && k.endsWith("-auth-token"),
    );
    if (!key) return null;
    try {
      return JSON.parse(localStorage.getItem(key))?.access_token ?? null;
    } catch {
      return null;
    }
  });
}

/** Fill the restaurant setup/profile form (labels are exact in the UI). */
async function fillRestaurantForm(page, data) {
  await page.getByLabel("Restaurant name").fill(data.name);
  if (data.slug !== undefined) {
    await page.getByLabel("Link slug (optional)").fill(data.slug);
  }
  if (data.logo_url !== undefined) {
    await page.getByLabel("Logo URL (optional)").fill(data.logo_url);
  }
  if (data.address !== undefined) {
    await page.getByLabel("Address").fill(data.address);
  }
  if (data.hours !== undefined) {
    await page.getByLabel("Hours").fill(data.hours);
  }
  if (data.phone !== undefined) {
    await page.getByLabel("Phone").fill(data.phone);
  }
}

/**
 * Complete the restaurant setup form on the dashboard and wait for the
 * dashboard (restaurant name heading + public menu link) to appear.
 * Returns the restaurant slug (from the public menu link href).
 */
async function createRestaurantViaUi(page, data) {
  await fillRestaurantForm(page, data);
  await page
    .getByRole("button", { name: "Create restaurant" })
    .click();
  await expect(
    page.getByRole("heading", { name: data.name }),
  ).toBeVisible({ timeout: 30_000 });
  const href = await page
    .getByRole("link", { name: "View public menu →" })
    .getAttribute("href");
  return href.split("/r/")[1];
}

module.exports = {
  errorBox,
  signUpNewOwner,
  signIn,
  signOut,
  getAccessToken,
  fillRestaurantForm,
  createRestaurantViaUi,
};
