import { useCallback, useEffect, useState } from "react";
import { apiDelete, apiGet, apiPost, apiPut, API_BASE } from "../lib/api";
import { useAuth } from "../lib/auth";
import { rupeesToPaise, formatPaise, VEG_LABELS } from "../lib/format";
import { uploadPhoto } from "../lib/photos";
import {
  DangerButton,
  ErrorBox,
  Field,
  GhostButton,
  inputClass,
  PrimaryButton,
  SpiceDots,
  Spinner,
  VegMark,
} from "../components/ui";

function ProfileForm({ initial, onSaved }) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    slug: initial?.slug ?? "",
    logo_url: initial?.logo_url ?? "",
    address: initial?.address ?? "",
    hours: initial?.hours ?? "",
    phone: initial?.phone ?? "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const saved = await apiPut("/api/restaurants/me", form, { auth: true });
      onSaved(saved);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
      <h2 className="text-lg font-semibold">
        {initial ? "Restaurant profile" : "Set up your restaurant"}
      </h2>
      {!initial ? (
        <p className="text-sm text-stone-600">
          This is the name and link your customers will see. You can change it
          later.
        </p>
      ) : null}
      <Field label="Restaurant name">
        <input
          required
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          className={inputClass}
          placeholder="Masala House"
        />
      </Field>
      <Field
        label="Link slug (optional)"
        hint="The public menu lives at /r/your-slug. Leave blank to use your restaurant name. Lowercase letters, numbers and dashes only."
      >
        <input
          value={form.slug}
          onChange={(e) => set("slug", e.target.value)}
          className={inputClass}
          placeholder="masala-house"
        />
      </Field>
      <Field label="Logo URL (optional)" hint="A link to your logo image. Leave blank for no logo.">
        <input
          value={form.logo_url}
          onChange={(e) => set("logo_url", e.target.value)}
          className={inputClass}
          placeholder="https://…/logo.png"
        />
      </Field>
      <Field label="Address">
        <input
          value={form.address}
          onChange={(e) => set("address", e.target.value)}
          className={inputClass}
          placeholder="12 MG Road, Bengaluru"
        />
      </Field>
      <Field label="Hours" hint='e.g. "11am – 11pm, closed Mondays"'>
        <input
          value={form.hours}
          onChange={(e) => set("hours", e.target.value)}
          className={inputClass}
          placeholder="11am – 11pm"
        />
      </Field>
      <Field label="Phone">
        <input
          value={form.phone}
          onChange={(e) => set("phone", e.target.value)}
          className={inputClass}
          placeholder="98765 43210"
        />
      </Field>
      <ErrorBox message={error} />
      <PrimaryButton type="submit" disabled={busy}>
        {busy ? "Saving…" : initial ? "Save profile" : "Create restaurant"}
      </PrimaryButton>
    </form>
  );
}

function ItemForm({ categoryId, initial, ownerId, onSaved, onCancel }) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    price: initial ? String(initial.price_paise / 100) : "",
    veg: initial?.veg ?? "veg",
    spice: initial?.spice ?? 0,
    bestseller: initial?.bestseller ?? false,
    in_stock: initial?.in_stock ?? true,
    photo_url: initial?.photo_url ?? "",
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const price_paise = rupeesToPaise(form.price);
    if (price_paise === null) {
      setError("Enter a valid price in rupees, e.g. 249.");
      return;
    }
    setBusy(true);
    try {
      let photo_url = form.photo_url;
      if (photoFile) {
        photo_url = await uploadPhoto(photoFile, ownerId);
      }
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        price_paise,
        photo_url,
        veg: form.veg,
        spice: Number(form.spice),
        bestseller: form.bestseller,
        in_stock: form.in_stock,
      };
      let saved;
      if (initial) {
        saved = await apiPut(`/api/restaurants/me/items/${initial.id}`, payload, {
          auth: true,
        });
      } else {
        saved = await apiPost(
          "/api/restaurants/me/items",
          { ...payload, category_id: categoryId },
          { auth: true },
        );
      }
      onSaved(saved);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-lg border border-green-700/30 bg-green-50/50 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Dish name">
          <input
            required
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            className={inputClass}
            placeholder="Paneer Tikka"
          />
        </Field>
        <Field label="Price (₹)">
          <input
            required
            inputMode="decimal"
            value={form.price}
            onChange={(e) => set("price", e.target.value)}
            className={inputClass}
            placeholder="249"
          />
        </Field>
      </div>
      <Field label="Description">
        <input
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          className={inputClass}
          placeholder="Char-grilled cottage cheese, mint chutney"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Veg">
          <select
            value={form.veg}
            onChange={(e) => set("veg", e.target.value)}
            className={inputClass}
          >
            {Object.entries(VEG_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Spice (0–3)">
          <select
            value={form.spice}
            onChange={(e) => set("spice", e.target.value)}
            className={inputClass}
          >
            <option value={0}>0 — None</option>
            <option value={1}>1 — Mild</option>
            <option value={2}>2 — Medium</option>
            <option value={3}>3 — Fiery</option>
          </select>
        </Field>
        <label className="flex items-end gap-2 pb-2 text-sm font-medium text-stone-700">
          <input
            type="checkbox"
            checked={form.bestseller}
            onChange={(e) => set("bestseller", e.target.checked)}
            className="h-4 w-4 accent-green-700"
          />
          Bestseller
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm font-medium text-stone-700">
          <input
            type="checkbox"
            checked={form.in_stock}
            onChange={(e) => set("in_stock", e.target.checked)}
            className="h-4 w-4 accent-green-700"
          />
          In stock
        </label>
      </div>
      <Field
        label="Photo"
        hint="Optional. Photos are compressed before upload (max 1200px)."
      >
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
          className="w-full text-sm"
        />
      </Field>
      {(photoFile || form.photo_url) && (
        <img
          src={photoFile ? URL.createObjectURL(photoFile) : form.photo_url}
          alt=""
          className="h-24 w-24 rounded-lg object-cover"
        />
      )}
      <ErrorBox message={error} />
      <div className="flex gap-2">
        <PrimaryButton type="submit" disabled={busy}>
          {busy ? "Saving…" : initial ? "Save dish" : "Add dish"}
        </PrimaryButton>
        <GhostButton type="button" onClick={onCancel}>
          Cancel
        </GhostButton>
      </div>
    </form>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [restaurant, setRestaurant] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [tab, setTab] = useState("menu");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [addingItemFor, setAddingItemFor] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const me = await apiGet("/api/restaurants/me", { auth: true });
      setRestaurant(me);
      const [cats, allItems] = await Promise.all([
        apiGet("/api/restaurants/me/categories", { auth: true }),
        apiGet("/api/restaurants/me/items", { auth: true }),
      ]);
      setCategories(cats);
      setItems(allItems);
    } catch (e) {
      if (e.status === 404) {
        setRestaurant(null);
      } else {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === "analytics" && restaurant) {
      apiGet("/api/restaurants/me/analytics", { auth: true })
        .then(setAnalytics)
        .catch((e) => setError(e.message));
    }
  }, [tab, restaurant]);

  async function addCategory(event) {
    event.preventDefault();
    if (!newCategory.trim()) return;
    try {
      await apiPost(
        "/api/restaurants/me/categories",
        { name: newCategory.trim() },
        { auth: true },
      );
      setNewCategory("");
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function moveCategory(id, direction) {
    try {
      await apiPost(
        `/api/restaurants/me/categories/${id}/move`,
        { direction },
        { auth: true },
      );
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function renameCategory(id, name) {
    if (!name.trim()) return;
    try {
      await apiPut(
        `/api/restaurants/me/categories/${id}`,
        { name: name.trim() },
        { auth: true },
      );
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function moveItem(id, direction) {
    try {
      await apiPost(
        `/api/restaurants/me/items/${id}/move`,
        { direction },
        { auth: true },
      );
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function doDelete() {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.kind === "item") {
        await apiDelete(`/api/restaurants/me/items/${confirmDelete.id}`, {
          auth: true,
        });
      } else {
        await apiDelete(`/api/restaurants/me/categories/${confirmDelete.id}`, {
          auth: true,
        });
      }
      setConfirmDelete(null);
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  if (loading) return <Spinner />;

  if (!restaurant) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <ErrorBox message={error} />
        <ProfileForm
          initial={null}
          onSaved={(saved) => {
            setRestaurant(saved);
            loadAll();
          }}
        />
      </div>
    );
  }

  const publicUrl = `${window.location.origin}/r/${restaurant.slug}`;
  const qrUrl = `${API_BASE}/api/r/${restaurant.slug}/qr`;
  const maxDayViews = Math.max(
    1,
    ...(analytics?.views_per_day.map((d) => d.views) ?? [1]),
  );

  const tabs = [
    ["menu", "Menu"],
    ["profile", "Profile"],
    ["qr", "QR code"],
    ["analytics", "Analytics"],
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">{restaurant.name}</h1>
        <a
          href={publicUrl}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-semibold text-green-700 hover:underline"
        >
          View public menu →
        </a>
      </div>
      <ErrorBox message={error} />

      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-stone-200 pb-px">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-t-lg px-4 py-2 text-sm font-semibold whitespace-nowrap ${
              tab === key
                ? "border-b-2 border-green-700 text-green-800"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <div className="mt-6">
          <ProfileForm
            initial={restaurant}
            onSaved={(saved) => {
              setRestaurant(saved);
              loadAll();
            }}
          />
          <p className="mt-4 text-sm text-stone-600">
            Public menu:{" "}
            <a href={publicUrl} className="font-medium text-green-700 hover:underline">
              {publicUrl}
            </a>
          </p>
        </div>
      )}

      {tab === "menu" && (
        <div className="mt-6 space-y-6">
          <form onSubmit={addCategory} className="flex gap-2">
            <input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className={inputClass}
              placeholder="New category, e.g. Starters"
            />
            <PrimaryButton type="submit">Add category</PrimaryButton>
          </form>

          {categories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">
              No categories yet. Add one above, then add dishes to it.
            </p>
          ) : null}

          {categories.map((category) => {
            const categoryItems = items.filter(
              (item) => item.category_id === category.id,
            );
            return (
              <section
                key={category.id}
                className="rounded-xl border border-stone-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    defaultValue={category.name}
                    onBlur={(e) => {
                      if (e.target.value !== category.name) {
                        renameCategory(category.id, e.target.value);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.target.blur();
                    }}
                    className="min-w-0 flex-1 rounded-md border border-transparent px-2 py-1 text-lg font-semibold hover:border-stone-200 focus:border-green-700 focus:outline-none"
                  />
                  <GhostButton onClick={() => moveCategory(category.id, "up")}>
                    ↑
                  </GhostButton>
                  <GhostButton onClick={() => moveCategory(category.id, "down")}>
                    ↓
                  </GhostButton>
                  <DangerButton
                    onClick={() =>
                      setConfirmDelete({ kind: "category", id: category.id, name: category.name })
                    }
                  >
                    Delete
                  </DangerButton>
                </div>

                <div className="mt-3 space-y-2">
                  {categoryItems.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center gap-3 rounded-lg border border-stone-200 px-3 py-2 ${
                        item.in_stock ? "" : "opacity-60"
                      }`}
                    >
                      {item.photo_url ? (
                        <img
                          src={item.photo_url}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-stone-100 text-xs text-stone-400">
                          No photo
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <VegMark veg={item.veg} size="sm" />
                          <span className="truncate text-sm font-semibold">
                            {item.name}
                          </span>
                          {item.bestseller ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                              Bestseller
                            </span>
                          ) : null}
                          {!item.in_stock ? (
                            <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-600">
                              Sold out
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                          <span>{formatPaise(item.price_paise)}</span>
                          <SpiceDots spice={item.spice} />
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <GhostButton onClick={() => moveItem(item.id, "up")}>↑</GhostButton>
                        <GhostButton onClick={() => moveItem(item.id, "down")}>↓</GhostButton>
                        <GhostButton onClick={() => setEditingItem(item)}>Edit</GhostButton>
                        <DangerButton
                          onClick={() =>
                            setConfirmDelete({ kind: "item", id: item.id, name: item.name })
                          }
                        >
                          Delete
                        </DangerButton>
                      </div>
                    </div>
                  ))}
                </div>

                {editingItem?.category_id === category.id && (
                  <div className="mt-3">
                    <ItemForm
                      categoryId={category.id}
                      initial={editingItem}
                      ownerId={user.id}
                      onSaved={() => {
                        setEditingItem(null);
                        loadAll();
                      }}
                      onCancel={() => setEditingItem(null)}
                    />
                  </div>
                )}
                {addingItemFor === category.id && !editingItem && (
                  <div className="mt-3">
                    <ItemForm
                      categoryId={category.id}
                      initial={null}
                      ownerId={user.id}
                      onSaved={() => {
                        setAddingItemFor(null);
                        loadAll();
                      }}
                      onCancel={() => setAddingItemFor(null)}
                    />
                  </div>
                )}
                {addingItemFor !== category.id && (
                  <GhostButton
                    className="mt-3"
                    onClick={() => {
                      setEditingItem(null);
                      setAddingItemFor(category.id);
                    }}
                  >
                    + Add dish
                  </GhostButton>
                )}
              </section>
            );
          })}
        </div>
      )}

      {tab === "qr" && (
        <div className="mt-6 rounded-xl border border-stone-200 bg-white p-5 text-center">
          <h2 className="text-lg font-semibold">Your table QR code</h2>
          <p className="mt-1 text-sm text-stone-600">
            Print this and put it on the tables. It opens your live menu.
          </p>
          <img
            src={qrUrl}
            alt={`QR code for ${restaurant.name}`}
            className="mx-auto mt-5 h-64 w-64 rounded-lg border border-stone-200"
          />
          <p className="mt-3 text-sm break-all">
            <a href={publicUrl} className="font-medium text-green-700 hover:underline">
              {publicUrl}
            </a>
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <a
              href={qrUrl}
              download={`${restaurant.slug}-qr.png`}
              className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
            >
              Download QR (PNG)
            </a>
            <GhostButton
              onClick={() => {
                navigator.clipboard?.writeText(publicUrl).catch(() => {});
              }}
            >
              Copy menu link
            </GhostButton>
          </div>
        </div>
      )}

      {tab === "analytics" && (
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Views — last 14 days</h2>
            <p className="text-sm text-stone-600">
              Total: <strong>{analytics?.total_views ?? 0}</strong> views
            </p>
            {!analytics ? (
              <Spinner />
            ) : (
              <div className="mt-4 flex h-32 items-end gap-1">
                {analytics.views_per_day.map((day) => (
                  <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-xs font-semibold text-stone-700">
                      {day.views || ""}
                    </span>
                    <div
                      className="w-full rounded-t bg-green-600"
                      style={{
                        height: `${Math.max(day.views ? 8 : 2, (day.views / maxDayViews) * 90)}px`,
                      }}
                      title={`${day.date}: ${day.views} views`}
                    />
                    <span className="text-[10px] text-stone-400">
                      {day.date.slice(5)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Most-viewed dishes</h2>
            {!analytics ? (
              <Spinner />
            ) : analytics.most_viewed.length === 0 ? (
              <p className="mt-2 text-sm text-stone-600">
                No dish views yet — views appear here once customers tap dishes
                on your menu.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {analytics.most_viewed.map((row) => (
                  <li
                    key={row.item_id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="font-medium">{row.name}</span>
                    <span className="text-stone-500">{row.views} views</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-lg">
            <h3 className="font-semibold">
              Delete {confirmDelete.kind === "item" ? "dish" : "category"}?
            </h3>
            <p className="mt-1 text-sm text-stone-600">
              “{confirmDelete.name}” will be removed
              {confirmDelete.kind === "category"
                ? " along with all its dishes"
                : ""}
              . This cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <GhostButton onClick={() => setConfirmDelete(null)}>
                Cancel
              </GhostButton>
              <DangerButton onClick={doDelete}>Delete</DangerButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
