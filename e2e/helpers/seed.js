const { apiURL, uniqueId } = require("./config");

/**
 * Seed data through the backend API with the signed-up owner's token.
 * Used by the public-menu specs: it is fast and deterministic, while the
 * dashboard specs already cover the same creates through the UI.
 */

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

async function createRestaurantViaApi(request, token, data) {
  const res = await request.put(`${apiURL}/api/restaurants/me`, {
    headers: authHeaders(token),
    data,
  });
  if (!res.ok()) {
    throw new Error(
      `create restaurant via API failed: ${res.status()} ${await res.text()}`,
    );
  }
  return res.json();
}

async function createCategoryViaApi(request, token, name) {
  const res = await request.post(`${apiURL}/api/restaurants/me/categories`, {
    headers: authHeaders(token),
    data: { name },
  });
  if (res.status() !== 201) {
    throw new Error(
      `create category via API failed: ${res.status()} ${await res.text()}`,
    );
  }
  return res.json();
}

async function createDishViaApi(request, token, dish) {
  const res = await request.post(`${apiURL}/api/restaurants/me/items`, {
    headers: authHeaders(token),
    data: dish,
  });
  if (res.status() !== 201) {
    throw new Error(
      `create dish via API failed: ${res.status()} ${await res.text()}`,
    );
  }
  return res.json();
}

async function deleteCategoryViaApi(request, token, categoryId) {
  const res = await request.delete(
    `${apiURL}/api/restaurants/me/categories/${categoryId}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok()) {
    throw new Error(
      `delete category via API failed: ${res.status()} ${await res.text()}`,
    );
  }
}

/**
 * Seed one restaurant with one category and three dishes (veg, non-veg,
 * sold-out). Returns { restaurant, category, dishes }.
 */
async function seedPublicMenu(request, token) {
  const stamp = uniqueId();
  const restaurant = await createRestaurantViaApi(request, token, {
    name: `E2E Diner ${stamp}`,
    slug: `e2e-diner-${stamp}`,
    address: "1 Test Road",
    hours: "10am – 10pm",
    phone: "98765 43210",
  });
  const category = await createCategoryViaApi(request, token, "Mains");
  const dishes = [];
  dishes.push(
    await createDishViaApi(request, token, {
      category_id: category.id,
      name: "Paneer Tikka",
      description: "Char-grilled cottage cheese, mint chutney",
      price_paise: 24900,
      photo_url: "",
      veg: "veg",
      spice: 2,
      bestseller: true,
      in_stock: true,
    }),
  );
  dishes.push(
    await createDishViaApi(request, token, {
      category_id: category.id,
      name: "Chicken Biryani",
      description: "Fragrant basmati, raita on the side",
      price_paise: 29900,
      photo_url: "",
      veg: "non-veg",
      spice: 3,
      bestseller: false,
      in_stock: true,
    }),
  );
  dishes.push(
    await createDishViaApi(request, token, {
      category_id: category.id,
      name: "Dal Makhani",
      description: "Slow-cooked black lentils, cream",
      price_paise: 19900,
      photo_url: "",
      veg: "veg",
      spice: 1,
      bestseller: false,
      in_stock: false,
    }),
  );
  return { restaurant, category, dishes };
}

module.exports = {
  createRestaurantViaApi,
  createCategoryViaApi,
  createDishViaApi,
  deleteCategoryViaApi,
  seedPublicMenu,
};
