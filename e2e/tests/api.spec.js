const { test, expect } = require("@playwright/test");
const { apiURL } = require("../helpers/config");

test.describe("public API (no auth)", () => {
  test("GET /health returns 200 ok", async ({ request }) => {
    const res = await request.get(`${apiURL}/health`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  test("GET /api/r/<unknown> returns 404", async ({ request }) => {
    const res = await request.get(`${apiURL}/api/r/no-such-slug-xyz`);
    expect(res.status()).toBe(404);
  });

  test("GET /api/r/<unknown>/qr returns 404", async ({ request }) => {
    const res = await request.get(`${apiURL}/api/r/no-such-slug-xyz/qr`);
    expect(res.status()).toBe(404);
  });

  test("GET /api/restaurants/me without a token returns 401", async ({
    request,
  }) => {
    const res = await request.get(`${apiURL}/api/restaurants/me`);
    expect(res.status()).toBe(401);
    expect((await res.json()).detail).toMatch(/bearer token/i);
  });

  test("POST /api/r/<unknown>/view returns 404", async ({ request }) => {
    const res = await request.post(`${apiURL}/api/r/no-such-slug-xyz/view`, {
      data: {},
    });
    expect(res.status()).toBe(404);
  });

  test("GET /api/restaurants/me/analytics without a token returns 401", async ({
    request,
  }) => {
    const res = await request.get(
      `${apiURL}/api/restaurants/me/analytics`,
    );
    expect(res.status()).toBe(401);
  });
});
