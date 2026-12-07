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

function ListIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM21 14v.01M14 21v.01M21 21v.01" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="M8 17v-5M13 17V7M18 17v-8" />
    </svg>
  );
}

function StoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M4 10v10h16V10" />
      <path d="M2 7l2-4h16l2 4" />
      <path d="M2 7h20" />
      <path d="M10 20v-6h4v6" />
    </svg>
  );
}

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
    <form onSubmit={submit} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-lg font-bold">
        {initial ? "Restaurant profile" : "Set up your restaurant"}
      </h2>
      {!initial ? (
        <p className="mt-1 text-sm text-stone-600">
          This is the name and link your customers will see. You can change it
          later.
        </p>
      ) : null}
      <div className="mt-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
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
            hint="The public menu lives at /r/your-slug. Leave blank to use your restaurant name."
          >
            <input
              value={form.slug}
              onChange={(e) => set("slug", e.target.value)}
              className={inputClass}
              placeholder="masala-house"
            />
          </Field>
        </div>
        <Field label="Logo URL (optional)" hint="A link to your logo image. Leave blank for no logo.">
          <input
            value={form.logo_url}
            onChange={(e) => set("logo_url", e.target.value)}
            className={inputClass}
            placeholder="https://…/logo.png"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Address">
            <input
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              className={inputClass}
              placeholder="12 MG Road, Bengaluru"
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
        </div>
        <Field label="Hours" hint='e.g. "11am – 11pm, closed Mondays"'>
          <input
            value={form.hours}
            onChange={(e) => set("hours", e.target.value)}
            className={inputClass}
            placeholder="11am – 11pm"
          />
        </Field>
      </div>
      <ErrorBox message={error} />
      <PrimaryButton type="submit" disabled={busy} className="mt-6 px-6 py-2.5">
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
      className="rounded-xl border border-green-700/30 bg-green-50/60 p-4 sm:p-5"
    >
      <p className="text-sm font-bold text-green-900">
        {initial ? `Edit ${initial.name}` : "Add a dish"}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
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
      <div className="mt-3">
        <Field label="Description">
          <input
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            className={inputClass}
            placeholder="Char-grilled cottage cheese, mint chutney"
          />
        </Field>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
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
      <div className="mt-3">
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
      </div>
      {(photoFile || form.photo_url) && (
        <img
          src={photoFile ? URL.createObjectURL(photoFile) : form.photo_url}
          alt=""
          className="mt-3 h-24 w-24 rounded-lg object-cover"
        />
      )}
      <ErrorBox message={error} />
      <div className="mt-4 flex gap-2">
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
  const [copied, setCopied] = useState(false);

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

  function copyLink(url) {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) return <Spinner />;

  if (!restaurant) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-green-700 text-white">
            <StoreIcon />
          </span>
          <h1 className="mt-4 text-2xl font-bold sm:text-3xl">
            Let&rsquo;s get your restaurant on the tables
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
            Three quick steps and your menu is live — no printing, no app for
            your customers to install.
          </p>
        </div>
        <ol className="mx-auto mt-8 grid gap-3 sm:grid-cols-3">
          {[
            ["1", "Name it", "Your restaurant and its public link."],
            ["2", "Add dishes", "Categories, photos, prices, veg tags."],
            ["3", "Print the QR", "One code on every table. Done."],
          ].map(([n, title, text]) => (
            <li
              key={n}
              className="rounded-xl border border-stone-200 bg-white p-4 text-center"
            >
              <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-full bg-green-100 text-sm font-bold text-green-800">
                {n}
              </span>
              <p className="mt-2 text-sm font-semibold">{title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-stone-500">
                {text}
              </p>
            </li>
          ))}
        </ol>
        <div className="mt-8">
          <ErrorBox message={error} />
          <ProfileForm
            initial={null}
            onSaved={(saved) => {
              setRestaurant(saved);
              loadAll();
            }}
          />
        </div>
      </div>
    );
  }

  const publicUrl = `${window.location.origin}/r/${restaurant.slug}`;
  const qrUrl = `${API_BASE}/api/r/${restaurant.slug}/qr`;
  const maxDayViews = Math.max(
    1,
    ...(analytics?.views_per_day.map((d) => d.views) ?? [1]),
  );
  const dishCount = items.length;
  const inStockCount = items.filter((i) => i.in_stock).length;
  const todayViews =
    analytics?.views_per_day?.[analytics.views_per_day.length - 1]?.views ?? 0;
  const topDish = analytics?.most_viewed?.[0];

  const tabs = [
    ["menu", "Menu", <ListIcon key="menu" />],
    ["qr", "QR code", <QrIcon key="qr" />],
    ["analytics", "Analytics", <ChartIcon key="analytics" />],
    ["profile", "Profile", <StoreIcon key="profile" />],
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-green-700 text-xl font-bold text-white">
            {restaurant.name.charAt(0).toUpperCase()}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold">{restaurant.name}</h1>
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">
                Live
              </span>
            </div>
            <p className="mt-0.5 text-sm text-stone-500">
              /r/{restaurant.slug}
              {restaurant.address ? ` · ${restaurant.address}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            View public menu →
          </a>
          <button
            onClick={() => copyLink(publicUrl)}
            className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
          >
            {copied ? "Copied!" : "Copy menu link"}
          </button>
        </div>
      </div>
      <div className="mt-4">
        <ErrorBox message={error} />
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-lg">
        {[
          [dishCount, dishCount === 1 ? "dish" : "dishes"],
          [categories.length, categories.length === 1 ? "category" : "categories"],
          [`${inStockCount}/${dishCount}`, "in stock"],
        ].map(([value, label]) => (
          <div
            key={label}
            className="rounded-xl border border-stone-200 bg-white px-4 py-3"
          >
            <p className="text-xl font-bold text-stone-900">{value}</p>
            <p className="text-xs text-stone-500">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr]">
        {/* Sidebar nav */}
        <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-4 lg:flex-col lg:overflow-visible lg:self-start">
          {tabs.map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold whitespace-nowrap ${
                tab === key
                  ? "bg-green-700 text-white"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              {icon}
              {label}
            </button>
          ))}
          <div className="mt-0 hidden rounded-xl border border-stone-200 bg-white p-4 lg:mt-4 lg:block">
            <img
              src={qrUrl}
              alt="Your table QR code"
              className="mx-auto h-28 w-28"
            />
            <p className="mt-3 text-center text-xs font-semibold text-stone-700">
              Your table QR code
            </p>
            <p className="mt-0.5 text-center text-[11px] leading-relaxed text-stone-500">
              Print it and put it on every table.
            </p>
            <button
              onClick={() => setTab("qr")}
              className="mt-3 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Download &amp; print
            </button>
          </div>
        </nav>

        {/* Content */}
        <div className="min-w-0">
          {tab === "profile" && (
            <div>
              <ProfileForm
                initial={restaurant}
                onSaved={(saved) => {
                  setRestaurant(saved);
                  loadAll();
                }}
              />
              <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
                <p className="text-sm font-semibold">Your public menu</p>
                <p className="mt-1 text-sm break-all">
                  <a href={publicUrl} className="font-medium text-green-700 hover:underline">
                    {publicUrl}
                  </a>
                </p>
                <button
                  onClick={() => copyLink(publicUrl)}
                  className="mt-3 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  {copied ? "Copied!" : "Copy link"}
                </button>
              </div>
            </div>
          )}

          {tab === "menu" && (
            <div className="space-y-6">
              <form
                onSubmit={addCategory}
                className="flex gap-2 rounded-xl border border-dashed border-stone-300 bg-white p-3"
              >
                <input
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className={inputClass}
                  placeholder="New category, e.g. Starters"
                />
                <PrimaryButton type="submit" className="shrink-0">
                  Add category
                </PrimaryButton>
              </form>

              {categories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
                  <p className="text-lg font-bold">No categories yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-stone-600">
                    Add a category above — Starters, Main Course, Beverages —
                    then add dishes to it. Your menu grows one dish at a time.
                  </p>
                </div>
              ) : null}

              {categories.map((category) => {
                const categoryItems = items.filter(
                  (item) => item.category_id === category.id,
                );
                return (
                  <section
                    key={category.id}
                    className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5"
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
                        aria-label="Category name"
                        className="min-w-[180px] flex-1 rounded-md border border-transparent px-2 py-1 text-lg font-bold hover:border-stone-200 focus:border-green-700 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-stone-400">
                          {categoryItems.length}{" "}
                          {categoryItems.length === 1 ? "dish" : "dishes"}
                        </span>
                        <GhostButton
                          onClick={() => moveCategory(category.id, "up")}
                          aria-label="Move category up"
                          className="px-2.5"
                        >
                          ↑
                        </GhostButton>
                        <GhostButton
                          onClick={() => moveCategory(category.id, "down")}
                          aria-label="Move category down"
                          className="px-2.5"
                        >
                          ↓
                        </GhostButton>
                        <DangerButton
                          onClick={() =>
                            setConfirmDelete({ kind: "category", id: category.id, name: category.name })
                          }
                          className="px-2.5"
                        >
                          Delete
                        </DangerButton>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
                      {categoryItems.map((item) => (
                        <div
                          key={item.id}
                          className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 ${
                            item.in_stock ? "" : "opacity-60"
                          }`}
                        >
                          {item.photo_url ? (
                            <img
                              src={item.photo_url}
                              alt=""
                              className="h-14 w-14 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-[11px] font-medium text-stone-400">
                              No photo
                            </span>
                          )}
                          <div className="min-w-40 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <VegMark veg={item.veg} size="sm" />
                              <span className="truncate text-sm font-semibold">
                                {item.name}
                              </span>
                              {item.bestseller ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-amber-800">
                                  Bestseller
                                </span>
                              ) : null}
                              {!item.in_stock ? (
                                <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-stone-600">
                                  Sold out
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-xs text-stone-500">
                              <span className="font-semibold text-stone-800">
                                {formatPaise(item.price_paise)}
                              </span>
                              <SpiceDots spice={item.spice} />
                              {item.description ? (
                                <span className="hidden truncate sm:inline">
                                  {item.description}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="ml-auto flex shrink-0 items-center gap-1">
                            <GhostButton
                              onClick={() => moveItem(item.id, "up")}
                              aria-label="Move dish up"
                              className="px-2 py-1 text-xs"
                            >
                              ↑
                            </GhostButton>
                            <GhostButton
                              onClick={() => moveItem(item.id, "down")}
                              aria-label="Move dish down"
                              className="px-2 py-1 text-xs"
                            >
                              ↓
                            </GhostButton>
                            <GhostButton
                              onClick={() => setEditingItem(item)}
                              className="px-2.5 py-1 text-xs"
                            >
                              Edit
                            </GhostButton>
                            <DangerButton
                              onClick={() =>
                                setConfirmDelete({ kind: "item", id: item.id, name: item.name })
                              }
                              className="px-2.5 py-1 text-xs"
                            >
                              Delete
                            </DangerButton>
                          </div>
                        </div>
                      ))}
                    </div>

                    {editingItem?.category_id === category.id && (
                      <div className="mt-4">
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
                      <div className="mt-4">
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
                      <button
                        onClick={() => {
                          setEditingItem(null);
                          setAddingItemFor(category.id);
                        }}
                        className="mt-4 w-full rounded-xl border border-dashed border-stone-300 py-2.5 text-sm font-semibold text-stone-600 hover:border-green-700 hover:text-green-800"
                      >
                        + Add dish to {category.name}
                      </button>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {tab === "qr" && (
            <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
              <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
                <h2 className="text-lg font-bold">Your table QR code</h2>
                <img
                  src={qrUrl}
                  alt={`QR code for ${restaurant.name}`}
                  className="mx-auto mt-5 h-60 w-60 rounded-xl border border-stone-200"
                />
                <p className="mt-4 text-sm break-all">
                  <a href={publicUrl} className="font-medium text-green-700 hover:underline">
                    {publicUrl}
                  </a>
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <a
                    href={qrUrl}
                    download={`${restaurant.slug}-qr.png`}
                    className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
                  >
                    Download QR (PNG)
                  </a>
                  <GhostButton onClick={() => copyLink(publicUrl)}>
                    {copied ? "Copied!" : "Copy menu link"}
                  </GhostButton>
                </div>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold">Put it on your tables</h3>
                <ol className="mt-4 space-y-4">
                  {[
                    ["Download the PNG", "One file, print as many copies as you need — it never expires."],
                    ["Print it big enough", "A5 or larger works well. One QR per table, at eye level where customers sit."],
                    ["That's the whole setup", "Customers scan it and your live menu opens. Change a price later and every table sees it — no reprinting."],
                  ].map(([title, text], i) => (
                    <li key={title} className="flex gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green-100 text-xs font-bold text-green-800">
                        {i + 1}
                      </span>
                      <div>
                        <p className="text-sm font-semibold">{title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-stone-600">
                          {text}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="mt-6 rounded-lg bg-stone-50 px-4 py-3 text-xs leading-relaxed text-stone-500">
                  Tip: if a table&rsquo;s QR gets torn or stained, just print
                  the same file again — the code never changes.
                </p>
              </div>
            </div>
          )}

          {tab === "analytics" && (
            <div className="space-y-4">
              {!analytics ? (
                <Spinner />
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-stone-200 bg-white p-4">
                      <p className="text-xl font-bold sm:text-2xl">
                        {analytics.total_views}
                      </p>
                      <p className="text-xs text-stone-500">views · 14 days</p>
                    </div>
                    <div className="rounded-xl border border-stone-200 bg-white p-4">
                      <p className="text-xl font-bold sm:text-2xl">{todayViews}</p>
                      <p className="text-xs text-stone-500">views · today</p>
                    </div>
                    <div className="rounded-xl border border-stone-200 bg-white p-4">
                      <p className="truncate text-xl font-bold sm:text-2xl">
                        {topDish ? topDish.name : "—"}
                      </p>
                      <p className="text-xs text-stone-500">
                        {topDish ? `${topDish.views} views · top dish` : "no dish views yet"}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold">Views — last 14 days</h2>
                    <div className="mt-5 flex h-36 items-end gap-1.5">
                      {analytics.views_per_day.map((day) => (
                        <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                          <span className="text-[11px] font-semibold text-stone-700">
                            {day.views || ""}
                          </span>
                          <div
                            className="w-full max-w-8 rounded-t-md bg-green-600"
                            style={{
                              height: `${Math.max(day.views ? 10 : 3, (day.views / maxDayViews) * 96)}px`,
                            }}
                            title={`${day.date}: ${day.views} views`}
                          />
                          <span className="text-[10px] text-stone-400">
                            {day.date.slice(5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold">Most-viewed dishes</h2>
                    {analytics.most_viewed.length === 0 ? (
                      <p className="mt-2 text-sm text-stone-600">
                        No dish views yet — views appear here once customers tap dishes
                        on your menu.
                      </p>
                    ) : (
                      <ul className="mt-4 space-y-3">
                        {analytics.most_viewed.map((row, i) => (
                          <li key={row.item_id} className="flex items-center gap-3 text-sm">
                            <span className="w-5 shrink-0 text-center text-xs font-bold text-stone-400">
                              {i + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {row.name}
                            </span>
                            <span className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-stone-100 sm:w-32">
                              <span
                                className="block h-full rounded-full bg-green-600"
                                style={{
                                  width: `${Math.max(6, (row.views / (analytics.most_viewed[0]?.views || 1)) * 100)}%`,
                                }}
                              />
                            </span>
                            <span className="w-14 shrink-0 text-right text-stone-500">
                              {row.views} views
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-lg font-bold text-red-700">
              !
            </span>
            <h3 className="mt-3 font-bold">
              Delete {confirmDelete.kind === "item" ? "dish" : "category"}?
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">
              &ldquo;{confirmDelete.name}&rdquo; will be removed
              {confirmDelete.kind === "category"
                ? " along with all its dishes"
                : ""}
              . This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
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
