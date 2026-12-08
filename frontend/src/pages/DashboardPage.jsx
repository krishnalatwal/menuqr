import { Fragment, useCallback, useEffect, useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, API_BASE } from "../lib/api";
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
    upi_id: initial?.upi_id ?? "",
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
        <Field
          label="UPI ID (for table orders)"
          hint="Customers pay you directly via UPI, e.g. yourname@okhdfcbank. Leave blank if you only take cash at the counter."
        >
          <input
            value={form.upi_id}
            onChange={(e) => set("upi_id", e.target.value)}
            className={inputClass}
            placeholder="yourname@okhdfcbank"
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

function OrdersIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M5 2h14v20l-2.3-1.5L14.4 22l-2.4-1.5L9.6 22l-2.3-1.5L5 22Z" />
      <path d="M9 7h6M9 11h6M9 15h4" />
    </svg>
  );
}

function ComboIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z" />
      <path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />
    </svg>
  );
}

const ORDER_STATUS_LABELS = {
  placed: "Placed",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  cancelled: "Cancelled",
};

const STATUS_STYLES = {
  placed: "bg-amber-100 text-amber-800",
  preparing: "bg-blue-100 text-blue-800",
  ready: "bg-green-100 text-green-800",
  served: "bg-stone-200 text-stone-600",
  cancelled: "bg-red-100 text-red-700",
};

function nextStep(order) {
  if (order.status === "placed") return ["preparing", "Start preparing"];
  if (order.status === "preparing") return ["ready", "Mark ready"];
  if (order.status === "ready") return ["served", "Mark served"];
  return null;
}

function OrderCard({ order, onAdvance, onVerifyPayment, onCancel, confirmCancel, setConfirmCancel, big }) {
  const [nextStatus, nextLabel] = nextStep(order) ?? [];
  return (
    <div
      className={`rounded-2xl border bg-white shadow-sm ${
        big ? "border-2 border-stone-900 p-5 sm:p-6" : "border-stone-200 p-4 sm:p-5"
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className={big ? "text-3xl font-black" : "text-lg font-bold"}>
          #{order.number} · Table {order.table_no}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLES[order.status]}`}
        >
          {ORDER_STATUS_LABELS[order.status]}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-stone-500">
        {new Date(order.created_at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}
        {order.customer_name ? ` · ${order.customer_name}` : ""}
        {order.customer_phone ? ` · ${order.customer_phone}` : ""}
      </p>
      <ul className={`mt-3 space-y-1.5 ${big ? "text-base" : "text-sm"}`}>
        {order.items.map((line) => (
          <li key={line.id}>
            <span className="font-semibold">{line.quantity} × </span>
            {line.name}
            <span className="float-right font-semibold">
              {formatPaise(line.price_paise * line.quantity)}
            </span>
            {line.note ? (
              <span className="block text-xs font-medium text-orange-700">
                Note: {line.note}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <div
        className={`mt-3 flex items-baseline justify-between border-t border-stone-100 pt-3 ${
          big ? "text-lg" : "text-sm"
        }`}
      >
        <span className="font-semibold">Total</span>
        <span className="font-bold">{formatPaise(order.total_paise)}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {order.payment_status === "verified" ? (
          <span className="rounded-full bg-green-100 px-2 py-0.5 font-bold text-green-800">
            ✓ Payment verified
          </span>
        ) : order.payment_status === "pending_verification" ? (
          <>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
              Paid by UPI — to verify
              {order.upi_ref ? ` · ref ${order.upi_ref}` : ""}
            </span>
            <button
              type="button"
              onClick={() => onVerifyPayment(order.id)}
              className="rounded-lg bg-green-700 px-2.5 py-1 font-semibold text-white hover:bg-green-800"
            >
              Verify payment
            </button>
          </>
        ) : (
          <span className="rounded-full bg-stone-100 px-2 py-0.5 font-bold text-stone-600">
            Unpaid — pay at the counter
          </span>
        )}
      </div>
      {nextLabel && confirmCancel !== order.id ? (
        <div className="mt-4 flex gap-2">
          <PrimaryButton
            onClick={() => onAdvance(order.id, nextStatus)}
            className={big ? "flex-1 py-3 text-base" : "flex-1"}
          >
            {nextLabel}
          </PrimaryButton>
          <DangerButton onClick={() => setConfirmCancel(order.id)}>
            Cancel
          </DangerButton>
        </div>
      ) : null}
      {confirmCancel === order.id ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm">
          <span className="flex-1 font-medium text-red-800">
            Cancel order #{order.number}?
          </span>
          <DangerButton onClick={() => onCancel(order.id)} className="px-2.5 py-1 text-xs">
            Yes, cancel
          </DangerButton>
          <GhostButton onClick={() => setConfirmCancel(null)} className="px-2.5 py-1 text-xs">
            Keep it
          </GhostButton>
        </div>
      ) : null}
    </div>
  );
}

function OrdersSection() {
  const [orders, setOrders] = useState([]);
  const [todayOrders, setTodayOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kitchen, setKitchen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      const [active, today] = await Promise.all([
        apiGet("/api/restaurants/me/orders?status=active", { auth: true }),
        apiGet("/api/restaurants/me/orders?today=true", { auth: true }),
      ]);
      setOrders(active);
      setTodayOrders(today);
      setError("");
    } catch (e) {
      // A 404 means the backend has no orders endpoint yet (Phase 1) —
      // treat it as "no orders" rather than an error.
      if (e.status === 404) {
        setOrders([]);
        setTodayOrders([]);
        setError("");
      } else {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Live list — new orders appear without a refresh.
  useEffect(() => {
    const timer = setInterval(loadOrders, 5000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  async function patchOrder(id, body) {
    try {
      await apiPatch(`/api/restaurants/me/orders/${id}`, body, { auth: true });
      setConfirmCancel(null);
      loadOrders();
    } catch (e) {
      setError(e.message);
    }
  }

  if (loading) return <Spinner />;

  const takings = todayOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((n, o) => n + o.total_paise, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Live orders</h2>
          <p className="text-sm text-stone-500">
            New orders appear here automatically — no refresh needed.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setKitchen(false)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${
              !kitchen
                ? "bg-green-700 text-white"
                : "border border-stone-300 bg-white text-stone-700"
            }`}
          >
            List view
          </button>
          <button
            type="button"
            onClick={() => setKitchen(true)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${
              kitchen
                ? "bg-green-700 text-white"
                : "border border-stone-300 bg-white text-stone-700"
            }`}
          >
            Kitchen tickets
          </button>
        </div>
      </div>

      <ErrorBox message={error} />

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <p className="text-lg font-bold">No live orders right now</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-stone-600">
            When a customer scans a table QR and places an order, it shows up
            here instantly.
          </p>
        </div>
      ) : kitchen ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              big
              confirmCancel={confirmCancel}
              setConfirmCancel={setConfirmCancel}
              onAdvance={(id, status) => patchOrder(id, { status })}
              onVerifyPayment={(id) =>
                patchOrder(id, { payment_status: "verified" })
              }
              onCancel={(id) => patchOrder(id, { status: "cancelled" })}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              confirmCancel={confirmCancel}
              setConfirmCancel={setConfirmCancel}
              onAdvance={(id, status) => patchOrder(id, { status })}
              onVerifyPayment={(id) =>
                patchOrder(id, { payment_status: "verified" })
              }
              onCancel={(id) => patchOrder(id, { status: "cancelled" })}
            />
          ))}
        </div>
      )}

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Today</h2>
          <p className="text-sm text-stone-600">
            Takings today (excl. cancelled):{" "}
            <strong className="text-stone-900">{formatPaise(takings)}</strong>{" "}
            · {todayOrders.filter((o) => o.status !== "cancelled").length}{" "}
            orders
          </p>
        </div>
        {todayOrders.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600">
            No orders today yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
            {todayOrders.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm"
              >
                <span className="font-bold">#{order.number}</span>
                <span className="text-stone-600">
                  Table {order.table_no} ·{" "}
                  {order.items.map((l) => `${l.quantity}× ${l.name}`).join(", ")}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLES[order.status]}`}
                >
                  {ORDER_STATUS_LABELS[order.status]}
                </span>
                <span className="ml-auto font-semibold">
                  {formatPaise(order.total_paise)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function CombosSection() {
  const [combos, setCombos] = useState([]);
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const loadCombos = useCallback(async () => {
    try {
      const [cs, allItems] = await Promise.all([
        apiGet("/api/restaurants/me/combos", { auth: true }),
        apiGet("/api/restaurants/me/items", { auth: true }),
      ]);
      setCombos(cs);
      setItems(allItems);
    } catch (e) {
      // A 404 means the backend has no combos endpoint yet (Phase 1) —
      // treat it as "no combos" rather than an error.
      if (e.status === 404) {
        setCombos([]);
      } else {
        setError(e.message);
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadCombos();
  }, [loadCombos]);

  function toggleSelect(id) {
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(0, 3),
    );
  }

  async function createCombo(event) {
    event.preventDefault();
    setError("");
    if (selected.length < 2) {
      setError("Pick 2 or 3 dishes for the combo.");
      return;
    }
    const price_paise = rupeesToPaise(price);
    if (price_paise === null || price_paise <= 0) {
      setError("Enter a valid combo price in rupees, e.g. 299.");
      return;
    }
    setBusy(true);
    try {
      await apiPost(
        "/api/restaurants/me/combos",
        { name: name.trim(), item_ids: selected, price_paise },
        { auth: true },
      );
      setName("");
      setPrice("");
      setSelected([]);
      loadCombos();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCombo(combo) {
    try {
      await apiPatch(
        `/api/restaurants/me/combos/${combo.id}`,
        { active: !combo.active },
        { auth: true },
      );
      loadCombos();
    } catch (e) {
      setError(e.message);
    }
  }

  async function deleteCombo(id) {
    try {
      await apiDelete(`/api/restaurants/me/combos/${id}`, { auth: true });
      loadCombos();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!loaded) return <Spinner />;

  const itemNames = {};
  for (const item of items) itemNames[item.id] = item.name;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Combos</h2>
        <p className="text-sm text-stone-500">
          Bundle 2–3 dishes at one fixed price. Combos show up as a card on
          your public menu.
        </p>
      </div>

      <form
        onSubmit={createCombo}
        className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <p className="font-bold">Create a combo</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Combo name">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="South Indian Combo"
            />
          </Field>
          <Field label="Combo price (₹)">
            <input
              required
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={inputClass}
              placeholder="299"
            />
          </Field>
        </div>
        <p className="mt-4 text-sm font-medium text-stone-700">
          Pick 2–3 dishes {selected.length > 0 ? `(${selected.length} selected)` : ""}
        </p>
        {items.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">
            Add dishes to your menu first, then bundle them here.
          </p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {items.map((item) => {
              const checked = selected.includes(item.id);
              const disabled = !checked && selected.length >= 3;
              return (
                <label
                  key={item.id}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                    disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer"
                  } ${checked ? "border-green-700 bg-green-50" : "border-stone-200 bg-white"}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleSelect(item.id)}
                    className="h-4 w-4 accent-green-700"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {item.name}
                  </span>
                  <span className="shrink-0 text-stone-500">
                    {formatPaise(item.price_paise)}
                  </span>
                </label>
              );
            })}
          </div>
        )}
        <ErrorBox message={error} />
        <PrimaryButton type="submit" disabled={busy} className="mt-4">
          {busy ? "Creating…" : "Create combo"}
        </PrimaryButton>
      </form>

      {combos.length === 0 ? (
        <p className="text-sm text-stone-600">
          No combos yet — create your first one above.
        </p>
      ) : (
        <div className="space-y-3">
          {combos.map((combo) => (
            <div
              key={combo.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-bold">
                  {combo.name}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      combo.active
                        ? "bg-green-100 text-green-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {combo.active ? "Live on menu" : "Paused"}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-stone-600">
                  {combo.item_ids
                    .map((id) => itemNames[id] ?? "Dish")
                    .join(" + ")}
                </p>
              </div>
              <span className="text-base font-bold">
                {formatPaise(combo.price_paise)}
              </span>
              <GhostButton onClick={() => toggleCombo(combo)}>
                {combo.active ? "Pause" : "Activate"}
              </GhostButton>
              <DangerButton onClick={() => deleteCombo(combo.id)}>
                Delete
              </DangerButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [restaurant, setRestaurant] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [tab, setTab] = useState("orders");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [addingItemFor, setAddingItemFor] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [copied, setCopied] = useState(false);
  const [specials, setSpecials] = useState({});
  const [specialFor, setSpecialFor] = useState(null);
  const [specialPrice, setSpecialPrice] = useState("");

  const loadAll = useCallback(async () => {
    setError("");
    // Only a 404 from /me itself means "no restaurant yet" (show setup).
    // A 404 from any later call must not wipe the restaurant we just got.
    try {
      const me = await apiGet("/api/restaurants/me", { auth: true });
      setRestaurant(me);
    } catch (e) {
      if (e.status === 404) {
        setRestaurant(null);
      } else {
        setError(e.message);
      }
      setLoading(false);
      return;
    }
    try {
      const [cats, allItems] = await Promise.all([
        apiGet("/api/restaurants/me/categories", { auth: true }),
        apiGet("/api/restaurants/me/items", { auth: true }),
      ]);
      setCategories(cats);
      setItems(allItems);
    } catch (e) {
      setError(e.message);
      setLoading(false);
      return;
    }
    // Specials live on the Phase 2 backend. An older backend answers 404
    // for /specials — that means "no specials", not "no restaurant".
    try {
      const todaySpecials = await apiGet("/api/restaurants/me/specials", {
        auth: true,
      });
      const specialMap = {};
      for (const s of todaySpecials) specialMap[s.item_id] = s.special_price_paise;
      setSpecials(specialMap);
    } catch (e) {
      if (e.status !== 404) setError(e.message);
      setSpecials({});
    }
    setLoading(false);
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

  async function saveSpecial(itemId) {
    const price_paise = rupeesToPaise(specialPrice);
    if (price_paise === null || price_paise <= 0) {
      setError("Enter a valid special price in rupees, e.g. 199.");
      return;
    }
    try {
      await apiPatch(
        `/api/restaurants/me/items/${itemId}/special`,
        { special_price_paise: price_paise },
        { auth: true },
      );
      setSpecialFor(null);
      setSpecialPrice("");
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function clearSpecial(itemId) {
    try {
      await apiPatch(
        `/api/restaurants/me/items/${itemId}/special`,
        { special_price_paise: null },
        { auth: true },
      );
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
            ["3", "Print the QR", "One code on every table — customers scan it and order."],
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
    ["orders", "Orders", <OrdersIcon key="orders" />],
    ["menu", "Menu", <ListIcon key="menu" />],
    ["combos", "Combos", <ComboIcon key="combos" />],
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
          {tab === "orders" && <OrdersSection />}

          {tab === "combos" && <CombosSection />}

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
                        <Fragment key={item.id}>
                        <div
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
                              {specials[item.id] !== undefined ? (
                                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-orange-800">
                                  ★ Special {formatPaise(specials[item.id])} today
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
                              onClick={() => {
                                if (specials[item.id] !== undefined) {
                                  clearSpecial(item.id);
                                } else {
                                  setSpecialFor(item.id);
                                  setSpecialPrice("");
                                }
                              }}
                              className="px-2.5 py-1 text-xs"
                              title={
                                specials[item.id] !== undefined
                                  ? "One tap turns today's special off"
                                  : "Set today's special price"
                              }
                            >
                              {specials[item.id] !== undefined ? "★ On" : "★ Special"}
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
                        {specialFor === item.id ? (
                          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2">
                            <span className="text-sm font-medium">
                              Today&rsquo;s special price for {item.name}:
                            </span>
                            <input
                              value={specialPrice}
                              onChange={(e) => setSpecialPrice(e.target.value)}
                              inputMode="decimal"
                              placeholder="₹"
                              aria-label="Special price in rupees"
                              className="w-24 rounded-md border border-stone-300 bg-white px-2 py-1 text-sm outline-none focus:border-green-700"
                            />
                            <PrimaryButton
                              onClick={() => saveSpecial(item.id)}
                              className="px-3 py-1 text-xs"
                            >
                              Save special
                            </PrimaryButton>
                            <GhostButton
                              onClick={() => setSpecialFor(null)}
                              className="px-2.5 py-1 text-xs"
                            >
                              Cancel
                            </GhostButton>
                            <span className="text-xs text-stone-500">
                              Regular price {formatPaise(item.price_paise)} —
                              special is for today only.
                            </span>
                          </div>
                        ) : null}
                        </Fragment>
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
                    ["That's the whole setup", "Customers scan it and your live menu opens — and they can order from the table. Change a price later and every table sees it — no reprinting."],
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
                <p className="mt-3 rounded-lg bg-green-50 px-4 py-3 text-xs leading-relaxed text-stone-600">
                  Table numbers: customers type their table number when they
                  order. For a table-specific link, add{" "}
                  <code className="font-semibold text-green-800">?t=4</code>{" "}
                  to your menu URL — the table number is filled in for them.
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
