const { test, expect } = require("@playwright/test");
const {
  errorBox,
  signUpNewOwner,
  fillRestaurantForm,
} = require("../helpers/auth");
const { uniqueId, baseURL, proxyFromEnv } = require("../helpers/config");

// browser.newPage() does not inherit the config's `use` options
// (baseURL, proxy, viewport), so the shared page gets an explicit context
// built from the same values.
const proxy = proxyFromEnv();

test.describe.serial("dashboard", () => {
  let page;
  let context;
  let slug;
  const stamp = uniqueId();
  const restaurantName = `E2E Bistro ${stamp}`;

  /** Dish row in the menu list, scoped by dish name. */
  const dishRow = (name) =>
    page.locator("div.rounded-lg.border", { hasText: name });

  /** Dish names in DOM order. */
  const dishNames = () =>
    page.locator("span.truncate").allTextContents();

  /** Category names in DOM order (rename inputs hold the names). */
  const categoryNames = () =>
    page
      .locator("section input")
      .evaluateAll((els) => els.map((el) => el.value));

  /** Open the "+ Add dish" form for a category (by its position). */
  async function openAddDish(sectionIndex = 0) {
    await page
      .locator("section")
      .nth(sectionIndex)
      .getByRole("button", { name: "+ Add dish" })
      .click();
    await expect(
      page.getByRole("button", { name: "Add dish", exact: true }),
    ).toBeVisible();
  }

  async function addDish({ name, price, description, veg, spice }) {
    await openAddDish();
    await page.getByLabel("Dish name").fill(name);
    await page.getByLabel("Price (₹)").fill(price);
    await page.getByLabel("Description").fill(description);
    await page.getByLabel("Veg").selectOption(veg);
    await page.getByLabel("Spice (0–3)").selectOption(String(spice));
    await page
      .getByRole("button", { name: "Add dish", exact: true })
      .click();
    await expect(dishRow(name)).toBeVisible();
  }

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({
      baseURL,
      ...(proxy ? { proxy, ignoreHTTPSErrors: true } : {}),
      viewport: { width: 1280, height: 720 },
    });
    page = await context.newPage();
    await signUpNewOwner(page);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("setup form blocks an empty restaurant name", async () => {
    await expect(
      page.getByRole("heading", { name: "Set up your restaurant" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Create restaurant" })
      .click();
    // Native `required` validation blocks the submit.
    await expect(
      page.getByRole("heading", { name: "Set up your restaurant" }),
    ).toBeVisible();
    expect(
      await page
        .getByLabel("Restaurant name")
        .evaluate((el) => el.validity.valid),
    ).toBe(false);
  });

  test("creates the restaurant and shows the public menu link", async () => {
    await fillRestaurantForm(page, {
      name: restaurantName,
      slug: `e2e-bistro-${stamp}`,
      address: "1 Test Road",
      hours: "10am – 10pm",
      phone: "98765 43210",
    });
    await page
      .getByRole("button", { name: "Create restaurant" })
      .click();
    await expect(
      page.getByRole("heading", { name: restaurantName }),
    ).toBeVisible();
    const href = await page
      .getByRole("link", { name: "View public menu →" })
      .getAttribute("href");
    slug = href.split("/r/")[1];
    expect(slug).toBe(`e2e-bistro-${stamp}`);
    expect(errorBox(page)).toBeHidden();
  });

  test("edits the profile and the change persists", async () => {
    await page.getByRole("button", { name: "Profile" }).click();
    await page.getByLabel("Hours").fill("9am – 11pm");
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.reload();
    await page.getByRole("button", { name: "Profile" }).click();
    await expect(page.getByLabel("Hours")).toHaveValue("9am – 11pm");
    await page.getByRole("button", { name: "Menu" }).click();
  });

  test("adds a category", async () => {
    await page
      .getByPlaceholder("New category, e.g. Starters")
      .fill("Starters");
    await page.getByRole("button", { name: "Add category" }).click();
    await expect(await categoryNames()).toContain("Starters");
  });

  test("renames a category", async () => {
    const renameInput = page.locator("section input").first();
    await renameInput.fill("Small Plates");
    await renameInput.blur();
    await expect(page.locator("section input").first()).toHaveValue(
      "Small Plates",
      { timeout: 10_000 },
    );
  });

  test("adds a dish with every field", async () => {
    await openAddDish();
    await page.getByLabel("Dish name").fill("Dish Alpha");
    await page.getByLabel("Price (₹)").fill("149");
    await page
      .getByLabel("Description")
      .fill("First dish, char-grilled and crisp");
    await page.getByLabel("Veg").selectOption("veg");
    await page.getByLabel("Spice (0–3)").selectOption("2");
    await page.getByLabel("Bestseller").check();
    await page
      .getByRole("button", { name: "Add dish", exact: true })
      .click();
    const row = dishRow("Dish Alpha");
    await expect(row).toBeVisible();
    await expect(row).toContainText("₹149");
    await expect(row).toContainText("Bestseller");
  });

  test("adds a second dish", async () => {
    await addDish({
      name: "Dish Beta",
      price: "199",
      description: "Second dish, slow-cooked",
      veg: "non-veg",
      spice: 3,
    });
    expect(await dishNames()).toEqual(["Dish Alpha", "Dish Beta"]);
  });

  test("moves a dish up", async () => {
    await dishRow("Dish Beta")
      .getByRole("button", { name: "↑" })
      .click();
    await expect
      .poll(dishNames, { timeout: 10_000 })
      .toEqual(["Dish Beta", "Dish Alpha"]);
  });

  test("adds a second category and moves it up", async () => {
    await page
      .getByPlaceholder("New category, e.g. Starters")
      .fill("Mains");
    await page.getByRole("button", { name: "Add category" }).click();
    await expect
      .poll(categoryNames, { timeout: 10_000 })
      .toEqual(["Small Plates", "Mains"]);

    await page
      .locator("section")
      .nth(1)
      .getByRole("button", { name: "↑" })
      .click();
    await expect
      .poll(categoryNames, { timeout: 10_000 })
      .toEqual(["Mains", "Small Plates"]);
  });

  test("edits a dish", async () => {
    await dishRow("Dish Alpha")
      .getByRole("button", { name: "Edit" })
      .click();
    await page.getByLabel("Price (₹)").fill("179");
    await page
      .getByRole("button", { name: "Save dish" })
      .click();
    await expect(dishRow("Dish Alpha")).toContainText("₹179");
  });

  test("marks a dish sold out", async () => {
    await dishRow("Dish Alpha")
      .getByRole("button", { name: "Edit" })
      .click();
    await page.getByLabel("In stock").uncheck();
    await page
      .getByRole("button", { name: "Save dish" })
      .click();
    await expect(dishRow("Dish Alpha")).toContainText("Sold out");
  });

  test("QR tab shows the QR image and a download link", async () => {
    await page.getByRole("button", { name: "QR code" }).click();
    const img = page.getByAltText(`QR code for ${restaurantName}`);
    await expect(img).toBeVisible();
    await expect
      .poll(
        () =>
          img.evaluate(
            (el) => el.complete && el.naturalWidth > 0,
          ),
        { timeout: 30_000 },
      )
      .toBe(true);
    const download = page.getByRole("link", {
      name: "Download QR (PNG)",
    });
    expect(await download.getAttribute("href")).toBe(
      expect.stringContaining(`/api/r/${slug}/qr`),
    );
  });

  test("analytics tab renders", async () => {
    await page.getByRole("button", { name: "Analytics" }).click();
    await expect(
      page.getByRole("heading", { name: "Views — last 14 days" }),
    ).toBeVisible();
    await expect(page.getByText(/Total: \d+ views/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Most-viewed dishes" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Menu" }).click();
  });

  test("deletes a dish after confirmation", async () => {
    await dishRow("Dish Beta")
      .getByRole("button", { name: "Delete" })
      .click();
    const dialog = page.locator("div.fixed.inset-0");
    await expect(
      dialog.getByRole("heading", { name: "Delete dish?" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(dishRow("Dish Beta")).toHaveCount(0);
    expect(await dishNames()).toEqual(["Dish Alpha"]);
  });

  test("deletes a category after confirmation", async () => {
    await page
      .locator("section")
      .nth(0)
      .getByRole("button", { name: "Delete" })
      .click();
    const dialog = page.locator("div.fixed.inset-0");
    await expect(
      dialog.getByRole("heading", { name: "Delete category?" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect
      .poll(categoryNames, { timeout: 10_000 })
      .toEqual(["Small Plates"]);
  });

  test("cleanup: deletes the remaining category and its dishes", async () => {
    await page
      .locator("section")
      .nth(0)
      .getByRole("button", { name: "Delete" })
      .click();
    const dialog = page.locator("div.fixed.inset-0");
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(
      page.getByText("No categories yet. Add one above, then add dishes to it."),
    ).toBeVisible();
    await expect(page.locator("section")).toHaveCount(0);
  });
});
