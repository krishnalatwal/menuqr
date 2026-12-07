const { test, expect } = require("@playwright/test");
const {
  errorBox,
  signUpNewOwner,
  signIn,
  signOut,
} = require("../helpers/auth");
const { uniqueId } = require("../helpers/config");

test.describe("auth", () => {
  test("sign-up happy path lands on the restaurant setup form", async ({
    page,
  }) => {
    const { email } = await signUpNewOwner(page);
    await expect(
      page.getByRole("heading", { name: "Set up your restaurant" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard$/);
    // The header now shows the logged-in nav.
    await expect(
      page.getByRole("link", { name: "Dashboard" }),
    ).toBeVisible();
    expect(email).toContain("@menuqr.dev");
  });

  test("sign-up validation blocks a short password and a bad email", async ({
    page,
  }) => {
    await page.goto("/signup");
    await page.getByLabel("Email").fill(`e2e+${uniqueId()}@menuqr.dev`);
    const password = page.getByLabel("Password");
    await password.fill("abc");
    await page.getByRole("button", { name: "Create account" }).click();
    // Native form validation (minLength=6) blocks the submit.
    await expect(page).toHaveURL(/\/signup$/);
    expect(await password.evaluate((el) => el.validity.valid)).toBe(false);

    await password.fill("long-enough-1");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/signup$/);
    expect(
      await page
        .getByLabel("Email")
        .evaluate((el) => el.validity.valid),
    ).toBe(false);
  });

  test("sign-up with an already-registered email shows an error", async ({
    page,
  }) => {
    const { email, password } = await signUpNewOwner(page);
    await signOut(page);

    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(errorBox(page)).toContainText(/already registered/i);
  });

  test("log-in happy path with a freshly created account", async ({
    page,
  }) => {
    const { email, password } = await signUpNewOwner(page);
    await signOut(page);
    await signIn(page, email, password);
    await expect(
      page.getByRole("heading", { name: "Set up your restaurant" }),
    ).toBeVisible();
  });

  test("log-in with the wrong password shows an error", async ({ page }) => {
    const { email } = await signUpNewOwner(page);
    await signOut(page);

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("definitely-wrong-1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(errorBox(page)).toContainText(/Invalid login credentials/i);
    await expect(page).toHaveURL(/\/login$/);
  });

  test("visiting /dashboard while logged out redirects to /login", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Sign in" }),
    ).toBeVisible();
  });

  test("log out returns to a logged-out state", async ({ page }) => {
    await signUpNewOwner(page);
    await signOut(page);
    await expect(
      page.getByRole("heading", { name: "Your menu, one QR away." }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Sign in" }),
    ).toBeVisible();
  });
});
