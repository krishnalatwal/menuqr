const { test, expect } = require("@playwright/test");

test.describe("landing page", () => {
  test("home loads with the right title and hero", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("MenuQR — QR menus for restaurants");
    await expect(
      page.getByRole("heading", { name: "Your menu, one QR away." }),
    ).toBeVisible();
    await expect(page.getByText("How it works")).toBeVisible();
    await expect(page.getByText("Why MenuQR")).toBeVisible();
  });

  test("header sign-in and create-menu links navigate", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Sign in" }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Sign in" }),
    ).toBeVisible();

    await page.goto("/");
    await page
      .getByRole("link", { name: "Create your menu", exact: true })
      .click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(
      page.getByRole("heading", { name: "Create your account" }),
    ).toBeVisible();
  });

  test("hero call-to-action goes to sign-up", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("link", { name: "Create your menu — free" })
      .click();
    await expect(page).toHaveURL(/\/signup$/);
  });
});
