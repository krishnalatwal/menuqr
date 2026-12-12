import { Fragment, useCallback, useEffect, useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, API_BASE, withOutlet } from "../lib/api";
import { useAuth } from "../lib/auth";
import { rupeesToPaise, formatPaise, formatPickupTime, VEG_LABELS } from "../lib/format";
import { uploadPhoto } from "../lib/photos";
import { downloadMenuXlsx, downloadReportXlsx, downloadTemplateXlsx } from "../lib/menuFile";
import MenuImportModal from "./MenuImportModal";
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

function StaffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </svg>
  );
}

function ProfileForm({ initial, outletId, onSaved }) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    slug: initial?.slug ?? "",
    logo_url: initial?.logo_url ?? "",
    address: initial?.address ?? "",
    hours: initial?.hours ?? "",
    phone: initial?.phone ?? "",
    upi_id: initial?.upi_id ?? "",
    whatsapp_number: initial?.whatsapp_number ?? "",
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
      const saved = await apiPut(
        withOutlet("/api/restaurants/me", outletId),
        form,
        { auth: true },
      );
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
        <Field
          label="WhatsApp number (for order alerts)"
          hint="Your WhatsApp number with country code, e.g. 919876543210. When a new order arrives you can tap “Send WhatsApp alert” to share it to this number — free, no WhatsApp API, nothing is sent automatically."
        >
          <input
            value={form.whatsapp_number}
            onChange={(e) => set("whatsapp_number", e.target.value)}
            className={inputClass}
            placeholder="919876543210"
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

function ItemForm({ categoryId, initial, ownerId, outletId, translation, onSaved, onCancel }) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    price: initial ? String(initial.price_paise / 100) : "",
    stock: initial?.stock_qty != null ? String(initial.stock_qty) : "",
    hindiName: translation?.name ?? "",
    hindiDescription: translation?.description ?? "",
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
        saved = await apiPut(
          withOutlet(`/api/restaurants/me/items/${initial.id}`, outletId),
          payload,
          { auth: true },
        );
      } else {
        saved = await apiPost(
          withOutlet("/api/restaurants/me/items", outletId),
          { ...payload, category_id: categoryId },
          { auth: true },
        );
      }
      // Stock on hand: blank means unlimited. The dedicated endpoint is
      // used because a null clears it, which the item update can't say.
      const stockTrimmed = form.stock.trim();
      const stockValue =
        stockTrimmed === "" ? null : Math.max(0, parseInt(stockTrimmed, 10) || 0);
      if (stockValue !== (initial?.stock_qty ?? null)) {
        saved = await apiPatch(
          withOutlet(`/api/restaurants/me/items/${saved.id}/stock`, outletId),
          { stock_qty: stockValue },
          { auth: true },
        );
      }
      // Hindi name/description for the EN/HI toggle on the public menu.
      const hindiName = form.hindiName.trim();
      const hindiDescription = form.hindiDescription.trim();
      if (hindiName || hindiDescription) {
        await apiPut(
          withOutlet(
            `/api/restaurants/me/items/${saved.id}/translation`,
            outletId,
          ),
          { lang: "hi", name: hindiName, description: hindiDescription },
          { auth: true },
        );
      } else if (translation) {
        await apiDelete(
          withOutlet(
            `/api/restaurants/me/items/${saved.id}/translation`,
            outletId,
          ),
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
        <Field
          label="Stock on hand (optional)"
          hint="Blank = unlimited. At 0 the dish shows sold out and can't be ordered."
        >
          <input
            inputMode="numeric"
            value={form.stock}
            onChange={(e) => set("stock", e.target.value.replace(/\D/g, ""))}
            className={inputClass}
            placeholder="e.g. 20"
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
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field
          label="Hindi name (optional)"
          hint="Shown when customers switch the menu to Hindi."
        >
          <input
            value={form.hindiName}
            onChange={(e) => set("hindiName", e.target.value)}
            className={inputClass}
            placeholder="पनीर टिक्का"
          />
        </Field>
        <Field label="Hindi description (optional)">
          <input
            value={form.hindiDescription}
            onChange={(e) => set("hindiDescription", e.target.value)}
            className={inputClass}
            placeholder="चारकोल पर सेंका पनीर"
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

function CouponIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M13 5v2M13 17v2M13 11v2" />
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

// A dish is out when the owner turned it off OR its stock ran out.
function isOutOfStock(item) {
  return !item.in_stock || (item.stock_qty != null && item.stock_qty <= 0);
}

// Free wa.me alert: opens WhatsApp with a prefilled order summary for the
// owner's number (set in the profile). Nothing is sent automatically and
// there is no paid WhatsApp API involved.
function whatsappAlertUrl(number, order) {
  const lines = order.items.map((l) => `${l.quantity} × ${l.name}`).join(", ");
  const where =
    order.order_type === "takeaway"
      ? "Takeaway"
      : `Table ${order.table_no}`;
  const text =
    `New order #${order.number} — ${where}: ${lines}. ` +
    `Total ${formatPaise(order.total_paise)}.` +
    (order.customer_name ? ` ${order.customer_name}` : "");
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

function OrderCard({ order, onAdvance, onVerifyPayment, onCancel, confirmCancel, setConfirmCancel, big, whatsappNumber }) {
  const [nextStatus, nextLabel] = nextStep(order) ?? [];
  return (
    <div
      className={`rounded-2xl border bg-white shadow-sm ${
        big ? "border-2 border-stone-900 p-5 sm:p-6" : "border-stone-200 p-4 sm:p-5"
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className={big ? "text-3xl font-black" : "text-lg font-bold"}>
          #{order.number} ·{" "}
          {order.order_type === "takeaway"
            ? "Takeaway"
            : `Table ${order.table_no}`}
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
        {order.order_type === "takeaway" && order.pickup_time ? (
          <span className="ml-1 font-semibold text-orange-700">
            · Ready by {formatPickupTime(order.pickup_time)}
          </span>
        ) : null}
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
      {order.discount_paise > 0 ? (
        <p className="mt-1 text-xs font-semibold text-green-700">
          Coupon {order.coupon_code} — saved {formatPaise(order.discount_paise)}
        </p>
      ) : null}
      {order.feedback ? (
        <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs leading-relaxed text-stone-600">
          <span className="font-semibold text-stone-800">Customer feedback: </span>
          “{order.feedback}”
        </p>
      ) : null}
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
      {order.status === "placed" && whatsappNumber ? (
        <div className="mt-3">
          <a
            href={whatsappAlertUrl(whatsappNumber, order)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700"
          >
            Send WhatsApp alert
          </a>
          <span className="ml-2 text-[11px] text-stone-500">
            Opens WhatsApp with this order prefilled — you choose who to send it to.
          </span>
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

function ReportSection({ outletId }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(todayStr);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(
    async (d) => {
      setLoading(true);
      try {
        const data = await apiGet(
          withOutlet(`/api/restaurants/me/report?date=${d}`, outletId),
          { auth: true },
        );
        setReport(data);
        setError("");
      } catch (e) {
        if (e.status !== 404) setError(e.message);
        setReport(null);
      } finally {
        setLoading(false);
      }
    },
    [outletId],
  );

  useEffect(() => {
    loadReport(date);
  }, [loadReport, date]);

  async function downloadReport() {
    if (!report) return;
    try {
      await downloadReportXlsx(`closing-report-${report.date}.xlsx`, report);
    } catch {
      setError("Couldn't download the report — please try again.");
    }
  }

  function printReport() {
    if (!report) return;
    const win = window.open("", "_blank", "width=700,height=800");
    if (!win) return;
    const inr = (paise) => `₹${(paise / 100).toLocaleString("en-IN")}`;
    const rows = (report.best_sellers ?? [])
      .map(
        (b) =>
          `<tr><td>${b.name}</td><td style="text-align:right">${b.qty}</td><td style="text-align:right">${inr(b.revenue_paise)}</td></tr>`,
      )
      .join("");
    win.document.write(`<!DOCTYPE html><html><head><title>Closing report — ${report.date}</title><style>
      body { font-family: sans-serif; color: #1c1917; max-width: 560px; margin: 32px auto; padding: 0 16px; }
      h1 { font-size: 22px; margin: 0; } p.sub { color: #78716c; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 14px; }
      td, th { padding: 6px 0; border-bottom: 1px solid #e7e5e4; text-align: left; }
      .total { font-size: 18px; font-weight: bold; margin-top: 16px; }
    </style></head><body>
      <h1>Closing report</h1><p class="sub">${report.date} · MenuQR</p>
      <table>
        <tr><td>Orders</td><td style="text-align:right">${report.orders_count}</td></tr>
        <tr><td>Revenue</td><td style="text-align:right">${inr(report.revenue_paise)}</td></tr>
        <tr><td>Paid by UPI</td><td style="text-align:right">${inr(report.upi_paise)}</td></tr>
        <tr><td>Paid at the counter</td><td style="text-align:right">${inr(report.counter_paise)}</td></tr>
      </table>
      <h2 style="font-size:16px;margin-top:24px">Best sellers</h2>
      <table><tr><th>Dish</th><th style="text-align:right">Qty</th><th style="text-align:right">Revenue</th></tr>${rows || '<tr><td colspan="3">No orders that day.</td></tr>'}</table>
      <script>window.onload = () => window.print();</script>
    </body></html>`);
    win.document.close();
    win.focus();
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Closing report</h2>
        <input
          type="date"
          value={date}
          max={todayStr}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          aria-label="Report date"
          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-green-700"
        />
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Spinner />
      ) : report ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [report.orders_count, "orders"],
              [formatPaise(report.revenue_paise), "revenue"],
              [formatPaise(report.upi_paise), "by UPI"],
              [formatPaise(report.counter_paise), "at the counter"],
            ].map(([value, label]) => (
              <div key={label} className="rounded-xl bg-stone-50 px-3 py-2.5">
                <p className="text-lg font-bold text-stone-900">{value}</p>
                <p className="text-xs text-stone-500">{label}</p>
              </div>
            ))}
          </div>
          {(report.best_sellers ?? []).length > 0 ? (
            <ul className="mt-4 space-y-1.5 border-t border-stone-100 pt-3 text-sm">
              {report.best_sellers.map((b) => (
                <li key={b.name} className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="font-semibold">{b.qty} × </span>
                    {b.name}
                  </span>
                  <span className="font-semibold">{formatPaise(b.revenue_paise)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-stone-600">No orders on this day.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton onClick={downloadReport} className="px-4 py-2 text-sm">
              Download Excel
            </PrimaryButton>
            <GhostButton onClick={printReport} className="px-4 py-2 text-sm">
              Print report
            </GhostButton>
          </div>
        </>
      ) : null}
    </section>
  );
}

function OrdersSection({ outletId, whatsappNumber }) {
  const [orders, setOrders] = useState([]);
  const [todayOrders, setTodayOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kitchen, setKitchen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      const [active, today] = await Promise.all([
        apiGet(withOutlet("/api/restaurants/me/orders?status=active", outletId), { auth: true }),
        apiGet(withOutlet("/api/restaurants/me/orders?today=true", outletId), { auth: true }),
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
  }, [outletId]);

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
      await apiPatch(withOutlet(`/api/restaurants/me/orders/${id}`, outletId), body, { auth: true });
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
          {!whatsappNumber ? (
            <p className="mx-auto mt-2 max-w-sm text-xs text-stone-500">
              Tip: add your WhatsApp number in Profile and a “Send WhatsApp
              alert” button appears on each new order.
            </p>
          ) : null}
        </div>
      ) : kitchen ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              big
              whatsappNumber={whatsappNumber}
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
              whatsappNumber={whatsappNumber}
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
              <li key={order.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold">#{order.number}</span>
                  <span className="text-stone-600">
                    {order.order_type === "takeaway"
                      ? "Takeaway"
                      : `Table ${order.table_no}`} ·{" "}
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
                </div>
                {order.feedback ? (
                  <p className="mt-1 pl-0 text-xs leading-relaxed text-stone-600">
                    <span className="font-semibold text-stone-800">
                      Feedback:{" "}
                    </span>
                    “{order.feedback}”
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ReportSection outletId={outletId} />
    </div>
  );
}

function CombosSection({ outletId }) {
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
        apiGet(withOutlet("/api/restaurants/me/combos", outletId), { auth: true }),
        apiGet(withOutlet("/api/restaurants/me/items", outletId), { auth: true }),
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
  }, [outletId]);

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
        withOutlet("/api/restaurants/me/combos", outletId),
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
        withOutlet(`/api/restaurants/me/combos/${combo.id}`, outletId),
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
      await apiDelete(withOutlet(`/api/restaurants/me/combos/${id}`, outletId), { auth: true });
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

function CouponsSection({ outletId, items }) {
  const [coupons, setCoupons] = useState([]);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [value, setValue] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [reward, setReward] = useState(null);
  const [rewardItemId, setRewardItemId] = useState("");
  const [rewardEvery, setRewardEvery] = useState("5");
  const [rewardBusy, setRewardBusy] = useState(false);
  const [rewardMsg, setRewardMsg] = useState("");
  const [loyalty, setLoyalty] = useState([]);

  const loadAll = useCallback(async () => {
    try {
      const [cs, rw, loy] = await Promise.all([
        apiGet(withOutlet("/api/restaurants/me/coupons", outletId), { auth: true }),
        apiGet(withOutlet("/api/restaurants/me/reward", outletId), { auth: true }),
        apiGet(withOutlet("/api/restaurants/me/loyalty", outletId), { auth: true }),
      ]);
      setCoupons(cs);
      setReward(rw);
      setRewardItemId(rw.reward_item_id ?? "");
      setRewardEvery(String(rw.reward_every ?? 5));
      setLoyalty(loy);
    } catch (e) {
      if (e.status !== 404) setError(e.message);
      setCoupons([]);
      setLoyalty([]);
    } finally {
      setLoaded(true);
    }
  }, [outletId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function createCoupon(event) {
    event.preventDefault();
    setError("");
    const valueNum = parseInt(value, 10);
    if (!code.trim()) {
      setError("Give the coupon a code, e.g. WELCOME10.");
      return;
    }
    if (!Number.isInteger(valueNum) || valueNum < 1) {
      setError("Enter a discount value — a percent (1–100) or rupees off.");
      return;
    }
    if (discountType === "percent" && valueNum > 100) {
      setError("A percent coupon can't be over 100%.");
      return;
    }
    const minPaise = minOrder.trim()
      ? rupeesToPaise(minOrder)
      : 0;
    if (minPaise === null) {
      setError("Enter a valid minimum order in rupees.");
      return;
    }
    setBusy(true);
    try {
      await apiPost(
        withOutlet("/api/restaurants/me/coupons", outletId),
        {
          code: code.trim(),
          discount_type: discountType,
          value: discountType === "flat" ? rupeesToPaise(String(valueNum)) : valueNum,
          min_order_paise: minPaise,
          expires_at: expiresAt,
        },
        { auth: true },
      );
      setCode("");
      setValue("");
      setMinOrder("");
      setExpiresAt("");
      loadAll();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCoupon(coupon) {
    try {
      await apiPatch(
        withOutlet(`/api/restaurants/me/coupons/${coupon.id}`, outletId),
        { active: !coupon.active },
        { auth: true },
      );
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function deleteCoupon(id) {
    try {
      await apiDelete(
        withOutlet(`/api/restaurants/me/coupons/${id}`, outletId),
        { auth: true },
      );
      setConfirmDelete(null);
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveReward(event) {
    event.preventDefault();
    setRewardMsg("");
    const every = parseInt(rewardEvery, 10);
    if (!Number.isInteger(every) || every < 1 || every > 20) {
      setRewardMsg("Pick a number of orders between 1 and 20.");
      return;
    }
    setRewardBusy(true);
    try {
      const saved = await apiPatch(
        withOutlet("/api/restaurants/me/reward", outletId),
        {
          reward_item_id: rewardItemId || null,
          reward_every: every,
        },
        { auth: true },
      );
      setReward(saved);
      setRewardMsg(
        saved.reward_dish_name
          ? `Saved — every ${saved.reward_every} served orders earn a free ${saved.reward_dish_name}.`
          : "Saved — no reward dish set.",
      );
      loadAll();
    } catch (e) {
      setRewardMsg(e.message);
    } finally {
      setRewardBusy(false);
    }
  }

  if (!loaded) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Coupons &amp; loyalty</h2>
        <p className="text-sm text-stone-500">
          Discount codes customers type at checkout, and the free dish that
          brings them back. Both are checked on the server, so a code or a
          reward can&rsquo;t be faked.
        </p>
      </div>

      <form
        onSubmit={createCoupon}
        className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <p className="font-bold">Create a coupon</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Coupon code" hint="Customers type this at checkout. Uppercase is fine — codes are case-insensitive.">
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className={inputClass}
              placeholder="WELCOME10"
            />
          </Field>
          <Field label="Discount type">
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value)}
              className={inputClass}
            >
              <option value="percent">Percent off (%)</option>
              <option value="flat">Flat off (₹)</option>
            </select>
          </Field>
          <Field
            label={discountType === "percent" ? "Percent off (1–100)" : "Flat off (₹)"}
          >
            <input
              required
              inputMode="numeric"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
              className={inputClass}
              placeholder={discountType === "percent" ? "10" : "50"}
            />
          </Field>
          <Field label="Minimum order (₹, optional)">
            <input
              inputMode="decimal"
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              className={inputClass}
              placeholder="e.g. 299"
            />
          </Field>
          <Field label="Expires on (optional)" hint="Leave blank and the coupon never expires.">
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <ErrorBox message={error} />
        <PrimaryButton type="submit" disabled={busy} className="mt-4">
          {busy ? "Creating…" : "Create coupon"}
        </PrimaryButton>
      </form>

      {coupons.length === 0 ? (
        <p className="text-sm text-stone-600">
          No coupons yet — create your first one above.
        </p>
      ) : (
        <div className="space-y-3">
          {coupons.map((coupon) => (
            <div
              key={coupon.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-bold">
                  {coupon.code}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      coupon.active
                        ? "bg-green-100 text-green-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {coupon.active ? "Live" : "Paused"}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-stone-600">
                  {coupon.discount_type === "percent"
                    ? `${coupon.value}% off`
                    : `${formatPaise(coupon.value)} off`}
                  {coupon.min_order_paise > 0
                    ? ` · min order ${formatPaise(coupon.min_order_paise)}`
                    : ""}
                  {coupon.expires_at ? ` · expires ${coupon.expires_at}` : " · never expires"}
                </p>
              </div>
              <GhostButton onClick={() => toggleCoupon(coupon)}>
                {coupon.active ? "Pause" : "Activate"}
              </GhostButton>
              {confirmDelete === coupon.id ? (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm">
                  <span className="font-medium text-red-800">Delete {coupon.code}?</span>
                  <DangerButton
                    onClick={() => deleteCoupon(coupon.id)}
                    className="px-2.5 py-1 text-xs"
                  >
                    Yes, delete
                  </DangerButton>
                  <GhostButton
                    onClick={() => setConfirmDelete(null)}
                    className="px-2.5 py-1 text-xs"
                  >
                    Keep
                  </GhostButton>
                </div>
              ) : (
                <DangerButton onClick={() => setConfirmDelete(coupon.id)}>
                  Delete
                </DangerButton>
              )}
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={saveReward}
        className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <p className="font-bold">Loyalty reward</p>
        <p className="mt-1 text-sm text-stone-600">
          Customers earn one stamp per served order (tracked by their phone
          number). After enough stamps they get a free dish at checkout.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Free reward dish">
            <select
              value={rewardItemId}
              onChange={(e) => setRewardItemId(e.target.value)}
              className={inputClass}
            >
              <option value="">No reward dish set</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {formatPaise(item.price_paise)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Served orders to earn it">
            <input
              inputMode="numeric"
              value={rewardEvery}
              onChange={(e) => setRewardEvery(e.target.value.replace(/\D/g, ""))}
              className={inputClass}
              placeholder="5"
            />
          </Field>
        </div>
        {rewardMsg ? (
          <p className="mt-2 text-sm font-medium text-green-700">{rewardMsg}</p>
        ) : null}
        <PrimaryButton type="submit" disabled={rewardBusy} className="mt-4">
          {rewardBusy ? "Saving…" : "Save loyalty reward"}
        </PrimaryButton>
      </form>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="font-bold">Loyalty stamps</h3>
        {loyalty.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">
            No stamps yet — they appear here once customers order with a phone
            number and their orders are served.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100 border-t border-stone-100">
            {loyalty.map((row) => (
              <li
                key={row.phone}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm"
              >
                <span className="font-semibold">{row.phone}</span>
                <span className="text-stone-600">
                  ⭐ {row.stamps} {row.stamps === 1 ? "stamp" : "stamps"}
                  {row.rewards_earned > 0
                    ? ` · ${row.rewards_earned} reward${row.rewards_earned === 1 ? "" : "s"} earned`
                    : ""}
                </span>
                {row.reward_available ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    Free {row.reward_dish_name} waiting
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function StaffSection({ outletId, restaurantSlug }) {
  const [staff, setStaff] = useState([]);
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [created, setCreated] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);

  const loadStaff = useCallback(async () => {
    try {
      const list = await apiGet(
        withOutlet("/api/restaurants/me/staff", outletId),
        { auth: true },
      );
      setStaff(list);
    } catch (e) {
      if (e.status !== 404) setError(e.message);
      setStaff([]);
    } finally {
      setLoaded(true);
    }
  }, [outletId]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  async function createStaff(event) {
    event.preventDefault();
    setError("");
    if (!/^\d{4,8}$/.test(pin)) {
      setError("The PIN must be 4–8 digits.");
      return;
    }
    setBusy(true);
    try {
      await apiPost(
        withOutlet("/api/restaurants/me/staff", outletId),
        { name: name.trim(), pin },
        { auth: true },
      );
      setCreated({ name: name.trim(), pin });
      setName("");
      setPin("");
      loadStaff();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeStaff(id) {
    try {
      await apiDelete(
        withOutlet(`/api/restaurants/me/staff/${id}`, outletId),
        { auth: true },
      );
      setConfirmRemove(null);
      loadStaff();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!loaded) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Kitchen staff</h2>
        <p className="text-sm text-stone-500">
          Give your kitchen a login that sees only the ticket board — no menu
          editing, no orders management, no settings. Staff sign in at{" "}
          <a
            href="/kitchen"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-green-700 hover:underline"
          >
            /kitchen
          </a>{" "}
          with this outlet&rsquo;s link slug, their name and their PIN.
        </p>
      </div>

      <form
        onSubmit={createStaff}
        className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <p className="font-bold">Add a kitchen login</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Staff name">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="Ravi"
            />
          </Field>
          <Field
            label="PIN (4–8 digits)"
            hint="Staff type this on the kitchen board. Keep it simple enough to remember, hard enough to guess."
          >
            <input
              required
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              className={inputClass}
              placeholder="1234"
            />
          </Field>
        </div>
        <ErrorBox message={error} />
        <PrimaryButton type="submit" disabled={busy} className="mt-4">
          {busy ? "Adding…" : "Add staff member"}
        </PrimaryButton>
      </form>

      {created ? (
        <div className="rounded-2xl border border-green-700/30 bg-green-50 p-5">
          <p className="font-bold text-green-900">
            {created.name}&rsquo;s kitchen login is ready
          </p>
          <p className="mt-2 text-sm text-green-900">
            Outlet link: <code className="font-semibold">{restaurantSlug}</code>
            {" · "}Name: <code className="font-semibold">{created.name}</code>
            {" · "}PIN: <code className="text-lg font-bold tracking-widest">{created.pin}</code>
          </p>
          <p className="mt-1 text-xs text-green-800">
            Share this once — the PIN is stored as a hash and can&rsquo;t be
            shown again. If it&rsquo;s forgotten, remove the staff member and
            add them again with a new PIN.
          </p>
          <GhostButton onClick={() => setCreated(null)} className="mt-3">
            Dismiss
          </GhostButton>
        </div>
      ) : null}

      {staff.length === 0 ? (
        <p className="text-sm text-stone-600">
          No kitchen staff yet for this outlet.
        </p>
      ) : (
        <div className="space-y-3">
          {staff.map((member) => (
            <div
              key={member.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 text-base font-bold text-green-800">
                {member.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{member.name}</p>
                <p className="text-xs text-stone-500">
                  Kitchen board only · added{" "}
                  {member.created_at
                    ? new Date(member.created_at).toLocaleDateString()
                    : "recently"}
                </p>
              </div>
              {confirmRemove === member.id ? (
                <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm">
                  <span className="font-medium text-red-800">
                    Remove {member.name}? Their login stops working at once.
                  </span>
                  <DangerButton
                    onClick={() => removeStaff(member.id)}
                    className="px-2.5 py-1 text-xs"
                  >
                    Yes, remove
                  </DangerButton>
                  <GhostButton
                    onClick={() => setConfirmRemove(null)}
                    className="px-2.5 py-1 text-xs"
                  >
                    Keep
                  </GhostButton>
                </div>
              ) : (
                <DangerButton onClick={() => setConfirmRemove(member.id)}>
                  Remove
                </DangerButton>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h3 className="font-bold">The kitchen board</h3>
        <p className="mt-1 text-sm leading-relaxed text-stone-600">
          Open{" "}
          <a
            href="/kitchen"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-green-700 hover:underline"
          >
            /kitchen
          </a>{" "}
          on a tablet in the kitchen and leave it on all day — it refreshes
          itself, highlights new orders, and staff advance orders Placed →
          Preparing → Ready. Serving an order and verifying payments stay
          with you, here in the dashboard.
        </p>
        <a
          href="/kitchen"
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-block rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
        >
          Open kitchen board →
        </a>
      </div>
    </div>
  );
}

function TableTentsCard({ restaurant }) {
  const [tables, setTables] = useState("10");

  function printTents() {
    const count = Math.max(1, Math.min(100, parseInt(tables, 10) || 10));
    const win = window.open("", "_blank", "width=900,height=800");
    if (!win) return;
    const cards = Array.from({ length: count }, (_, i) => i + 1)
      .map(
        (n) => `
        <div class="tent">
          <div class="name">${restaurant.name}</div>
          <img src="${API_BASE}/api/r/${restaurant.slug}/qr?t=${n}" alt="QR code for table ${n}" />
          <div class="table">Table ${n}</div>
          <div class="hint">Scan to see the menu &amp; order</div>
        </div>`,
      )
      .join("");
    win.document.write(`<!DOCTYPE html><html><head><title>Table tents — ${restaurant.name}</title><style>
      body { font-family: sans-serif; margin: 0; }
      .page { display: grid; grid-template-columns: 1fr 1fr; }
      .tent { border: 1px dashed #a8a29e; text-align: center; padding: 28px 12px; break-inside: avoid; }
      .tent img { width: 170px; height: 170px; }
      .name { font-size: 15px; font-weight: bold; color: #166534; }
      .table { font-size: 30px; font-weight: 900; margin-top: 6px; }
      .hint { font-size: 12px; color: #78716c; margin-top: 4px; }
    </style></head><body><div class="page">${cards}</div>
    <script>
      // Wait for every tent QR to arrive before printing — printing on
      // load would send blank squares to the printer for any image still
      // in flight.
      const imgs = Array.from(document.images);
      Promise.all(
        imgs.map(
          (img) =>
            img.complete
              ? 1
              : new Promise((res) => {
                  img.onload = res;
                  img.onerror = res;
                }),
        ),
      ).then(() => window.print());
    </script></body></html>`);
    win.document.close();
    win.focus();
  }

  return (
    <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-bold">Table tents — one QR per table</h3>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">
        Each tent&rsquo;s QR opens the menu with that table already filled
        in, so customers never type their table number. Print one per table
        and stand them up where customers sit.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <Field label="How many tables?">
          <input
            inputMode="numeric"
            value={tables}
            onChange={(e) => setTables(e.target.value.replace(/\D/g, "").slice(0, 3))}
            className={inputClass}
            placeholder="10"
          />
        </Field>
        <PrimaryButton onClick={printTents} className="px-4 py-2 text-sm">
          Preview &amp; print table tents
        </PrimaryButton>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [restaurant, setRestaurant] = useState(null);
  const [outlets, setOutlets] = useState([]);
  const [outletId, setOutletId] = useState(null);
  const [showNewOutlet, setShowNewOutlet] = useState(false);
  const [newOutletName, setNewOutletName] = useState("");
  const [newOutletSlug, setNewOutletSlug] = useState("");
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
  const [translations, setTranslations] = useState({});
  const [ratings, setRatings] = useState([]);
  const [showImport, setShowImport] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    // Only a 404 from /me itself means "no restaurant yet" (show setup).
    // A 404 from any later call must not wipe the restaurant we just got.
    try {
      const me = await apiGet(withOutlet("/api/restaurants/me", outletId), {
        auth: true,
      });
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
    // All of the owner's outlets (for the switcher). An older backend
    // answers 404 for /all — then there is just this one outlet.
    try {
      const all = await apiGet("/api/restaurants/me/all", { auth: true });
      setOutlets(all);
    } catch (e) {
      if (e.status !== 404) setError(e.message);
      setOutlets([]);
    }
    try {
      const [cats, allItems] = await Promise.all([
        apiGet(withOutlet("/api/restaurants/me/categories", outletId), {
          auth: true,
        }),
        apiGet(withOutlet("/api/restaurants/me/items", outletId), {
          auth: true,
        }),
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
      const todaySpecials = await apiGet(
        withOutlet("/api/restaurants/me/specials", outletId),
        { auth: true },
      );
      const specialMap = {};
      for (const s of todaySpecials) specialMap[s.item_id] = s.special_price_paise;
      setSpecials(specialMap);
    } catch (e) {
      if (e.status !== 404) setError(e.message);
      setSpecials({});
    }
    // Hindi translations for the EN/HI menu toggle.
    try {
      const rows = await apiGet(
        withOutlet("/api/restaurants/me/translations", outletId),
        { auth: true },
      );
      const map = {};
      for (const row of rows) {
        if (row.item_id) map[`item:${row.item_id}`] = row;
        if (row.category_id) map[`cat:${row.category_id}`] = row;
      }
      setTranslations(map);
    } catch (e) {
      if (e.status !== 404) setError(e.message);
      setTranslations({});
    }
    setLoading(false);
  }, [outletId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === "analytics" && restaurant) {
      apiGet(withOutlet("/api/restaurants/me/analytics", outletId), { auth: true })
        .then(setAnalytics)
        .catch((e) => setError(e.message));
      apiGet(withOutlet("/api/restaurants/me/ratings", outletId), { auth: true })
        .then(setRatings)
        .catch(() => setRatings([]));
    }
  }, [tab, restaurant, outletId]);

  async function createOutlet(event) {
    event.preventDefault();
    if (!newOutletName.trim()) return;
    try {
      const created = await apiPost(
        "/api/restaurants/me/outlets",
        { name: newOutletName.trim(), slug: newOutletSlug.trim() || undefined },
        { auth: true },
      );
      setNewOutletName("");
      setNewOutletSlug("");
      setShowNewOutlet(false);
      setOutletId(created.id);
      setTab("profile");
    } catch (e) {
      setError(e.message);
    }
  }

  async function addCategory(event) {
    event.preventDefault();
    if (!newCategory.trim()) return;
    try {
      await apiPost(
        withOutlet("/api/restaurants/me/categories", outletId),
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
        withOutlet(`/api/restaurants/me/categories/${id}/move`, outletId),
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
        withOutlet(`/api/restaurants/me/categories/${id}`, outletId),
        { name: name.trim() },
        { auth: true },
      );
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveCategoryTranslation(id, hindiName) {
    try {
      if (hindiName.trim()) {
        await apiPut(
          withOutlet(`/api/restaurants/me/categories/${id}/translation`, outletId),
          { lang: "hi", name: hindiName.trim() },
          { auth: true },
        );
      } else {
        await apiDelete(
          withOutlet(`/api/restaurants/me/categories/${id}/translation`, outletId),
          { auth: true },
        );
      }
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function moveItem(id, direction) {
    try {
      await apiPost(
        withOutlet(`/api/restaurants/me/items/${id}/move`, outletId),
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
        await apiDelete(withOutlet(`/api/restaurants/me/items/${confirmDelete.id}`, outletId), {
          auth: true,
        });
      } else {
        await apiDelete(withOutlet(`/api/restaurants/me/categories/${confirmDelete.id}`, outletId), {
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
        withOutlet(`/api/restaurants/me/items/${itemId}/special`, outletId),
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
        withOutlet(`/api/restaurants/me/items/${itemId}/special`, outletId),
        { special_price_paise: null },
        { auth: true },
      );
      loadAll();
    } catch (e) {
      setError(e.message);
    }
  }

  async function exportMenu() {
    try {
      await downloadMenuXlsx(
        `${restaurant.slug}-menu.xlsx`,
        categories,
        items,
        translations,
      );
    } catch {
      setError("Couldn't download the menu file — please try again.");
    }
  }

  async function downloadTemplate() {
    try {
      await downloadTemplateXlsx("menuqr-menu-template.xlsx");
    } catch {
      setError("Couldn't download the template — please try again.");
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
  // Stock-aware: a dish at 0 stock counts as out, even if its in_stock
  // flag is still on (the flag is only what the owner toggled by hand).
  const inStockCount = items.filter((i) => !isOutOfStock(i)).length;
  const todayViews =
    analytics?.views_per_day?.[analytics.views_per_day.length - 1]?.views ?? 0;
  const topDish = analytics?.most_viewed?.[0];
  const maxBestSellerQty = Math.max(
    1,
    ...(analytics?.best_sellers.map((b) => b.qty) ?? [1]),
  );
  const maxDayRevenue = Math.max(
    1,
    ...(analytics?.revenue_per_day.map((d) => d.revenue_paise) ?? [1]),
  );
  const maxPeakOrders = Math.max(
    1,
    ...(analytics?.peak_hours.map((h) => h.orders) ?? [1]),
  );
  const todayRevenue =
    analytics?.revenue_per_day?.[analytics.revenue_per_day.length - 1];
  const peakHour = (analytics?.peak_hours ?? []).reduce(
    (best, h) => (h.orders > (best?.orders ?? -1) ? h : best),
    null,
  );

  const tabs = [
    ["orders", "Orders", <OrdersIcon key="orders" />],
    ["menu", "Menu", <ListIcon key="menu" />],
    ["combos", "Combos", <ComboIcon key="combos" />],
    ["coupons", "Coupons", <CouponIcon key="coupons" />],
    ["qr", "QR code", <QrIcon key="qr" />],
    ["staff", "Staff", <StaffIcon key="staff" />],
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

      {/* Outlet switcher */}
      {outlets.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="text-sm font-semibold text-stone-600">
            Outlet:
          </label>
          <select
            value={outletId ?? outlets[0]?.id ?? ""}
            onChange={(e) => {
              setOutletId(e.target.value || null);
              setTab("orders");
            }}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-green-700"
            aria-label="Choose outlet"
          >
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · /r/{o.slug}
              </option>
            ))}
          </select>
          <span className="text-xs text-stone-500">
            {outlets.length === 1
              ? "One outlet — each outlet has its own menu, orders, QR and UPI ID."
              : `${outlets.length} outlets — switch to see each one’s menu, orders and QR.`}
          </span>
          {!showNewOutlet ? (
            <GhostButton onClick={() => setShowNewOutlet(true)} className="text-xs">
              + New outlet
            </GhostButton>
          ) : null}
        </div>
      ) : null}
      {showNewOutlet ? (
        <form
          onSubmit={createOutlet}
          className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-green-700/30 bg-green-50/60 p-3"
        >
          <Field label="Outlet name">
            <input
              required
              value={newOutletName}
              onChange={(e) => setNewOutletName(e.target.value)}
              className={inputClass}
              placeholder="Masala House — Andheri"
            />
          </Field>
          <Field label="Link slug (optional)">
            <input
              value={newOutletSlug}
              onChange={(e) => setNewOutletSlug(e.target.value)}
              className={inputClass}
              placeholder="masala-house-andheri"
            />
          </Field>
          <PrimaryButton type="submit" className="px-4 py-2 text-sm">
            Create outlet
          </PrimaryButton>
          <GhostButton
            type="button"
            onClick={() => setShowNewOutlet(false)}
            className="px-3 py-2 text-sm"
          >
            Cancel
          </GhostButton>
        </form>
      ) : null}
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
          {tab === "orders" && (
            <OrdersSection
              outletId={outletId}
              whatsappNumber={restaurant.whatsapp_number}
            />
          )}

          {tab === "combos" && <CombosSection outletId={outletId} />}

          {tab === "coupons" && (
            <CouponsSection outletId={outletId} items={items} />
          )}

          {tab === "staff" && (
            <StaffSection outletId={outletId} restaurantSlug={restaurant.slug} />
          )}

          {tab === "profile" && (
            <div>
              <ProfileForm
                initial={restaurant}
                outletId={outletId}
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
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">Bulk menu tools</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-stone-500">
                    Already have your menu in a spreadsheet? Import it — or
                    export this menu, edit it, and import it back.
                  </p>
                </div>
                <PrimaryButton onClick={() => setShowImport(true)}>
                  Import menu
                </PrimaryButton>
                <GhostButton onClick={exportMenu}>
                  Download menu as Excel
                </GhostButton>
                <GhostButton onClick={downloadTemplate}>
                  Download template
                </GhostButton>
              </div>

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
                    <div className="mt-2 flex items-center gap-2">
                      <span className="shrink-0 text-xs font-medium text-stone-500">
                        हिन्दी name:
                      </span>
                      <input
                        defaultValue={translations[`cat:${category.id}`]?.name ?? ""}
                        onBlur={(e) => {
                          const current =
                            translations[`cat:${category.id}`]?.name ?? "";
                          if (e.target.value !== current) {
                            saveCategoryTranslation(category.id, e.target.value);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.target.blur();
                        }}
                        aria-label="Hindi category name"
                        placeholder="हिन्दी नाम (optional) — shown when customers switch to Hindi"
                        className="min-w-[140px] flex-1 rounded-md border border-transparent px-2 py-1 text-sm text-stone-600 hover:border-stone-200 focus:border-green-700 focus:outline-none"
                      />
                    </div>

                    <div className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
                      {categoryItems.map((item) => (
                        <Fragment key={item.id}>
                        <div
                          className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 ${
                            isOutOfStock(item) ? "opacity-60" : ""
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
                              ) : item.stock_qty != null && item.stock_qty <= 0 ? (
                                <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-stone-600">
                                  Sold out — no stock
                                </span>
                              ) : item.stock_qty != null && item.stock_qty < 5 ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-amber-800">
                                  Low stock: {item.stock_qty} left
                                </span>
                              ) : null}
                              {item.stock_qty != null && item.stock_qty >= 5 ? (
                                <span className="text-[11px] font-medium whitespace-nowrap text-stone-500">
                                  Stock: {item.stock_qty}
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
                          outletId={outletId}
                          translation={translations[`item:${editingItem.id}`]}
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
                          outletId={outletId}
                          translation={null}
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
            <>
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
              <TableTentsCard restaurant={restaurant} />
            </>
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

                  {/* Analytics v2 — from orders, not views */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-stone-200 bg-white p-4">
                      <p className="text-xl font-bold sm:text-2xl">
                        {todayRevenue ? formatPaise(todayRevenue.revenue_paise) : "₹0"}
                      </p>
                      <p className="text-xs text-stone-500">revenue · today</p>
                    </div>
                    <div className="rounded-xl border border-stone-200 bg-white p-4">
                      <p className="text-xl font-bold sm:text-2xl">
                        {todayRevenue ? todayRevenue.orders : 0}
                      </p>
                      <p className="text-xs text-stone-500">orders · today</p>
                    </div>
                    <div className="rounded-xl border border-stone-200 bg-white p-4">
                      <p className="truncate text-xl font-bold sm:text-2xl">
                        {peakHour && peakHour.orders > 0
                          ? `${peakHour.hour}:00`
                          : "—"}
                      </p>
                      <p className="text-xs text-stone-500">
                        {peakHour && peakHour.orders > 0
                          ? `${peakHour.orders} orders · busiest hour`
                          : "no orders yet"}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold">Best sellers — last 14 days</h2>
                    {(analytics.best_sellers ?? []).length === 0 ? (
                      <p className="mt-2 text-sm text-stone-600">
                        No orders yet — best sellers appear here once customers
                        start ordering.
                      </p>
                    ) : (
                      <ul className="mt-4 space-y-3">
                        {analytics.best_sellers.map((row, i) => (
                          <li key={row.name} className="flex items-center gap-3 text-sm">
                            <span className="w-5 shrink-0 text-center text-xs font-bold text-stone-400">
                              {i + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {row.name}
                            </span>
                            <span className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-stone-100 sm:w-32">
                              <span
                                className="block h-full rounded-full bg-orange-500"
                                style={{
                                  width: `${Math.max(6, (row.qty / maxBestSellerQty) * 100)}%`,
                                }}
                              />
                            </span>
                            <span className="w-16 shrink-0 text-right text-stone-500">
                              {row.qty} sold
                            </span>
                            <span className="w-16 shrink-0 text-right font-semibold">
                              {formatPaise(row.revenue_paise)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold">Revenue — last 14 days</h2>
                    <div className="mt-5 flex h-36 items-end gap-1.5">
                      {(analytics.revenue_per_day ?? []).map((day) => (
                        <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                          <span className="text-[11px] font-semibold text-stone-700">
                            {day.revenue_paise ? formatPaise(day.revenue_paise) : ""}
                          </span>
                          <div
                            className="w-full max-w-8 rounded-t-md bg-orange-500"
                            style={{
                              height: `${Math.max(day.revenue_paise ? 10 : 3, (day.revenue_paise / maxDayRevenue) * 96)}px`,
                            }}
                            title={`${day.date}: ${formatPaise(day.revenue_paise)} · ${day.orders} orders`}
                          />
                          <span className="text-[10px] text-stone-400">
                            {day.date.slice(5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold">Peak hours</h2>
                    <p className="mt-1 text-sm text-stone-500">
                      When your orders come in — plan staffing and prep around
                      the tall bars.
                    </p>
                    <div className="mt-5 flex h-36 items-end gap-1">
                      {(analytics.peak_hours ?? []).map((h) => (
                        <div key={h.hour} className="flex flex-1 flex-col items-center gap-1">
                          <span className="text-[10px] font-semibold text-stone-700">
                            {h.orders || ""}
                          </span>
                          <div
                            className={`w-full rounded-t-sm ${
                              peakHour && h.hour === peakHour.hour && h.orders > 0
                                ? "bg-orange-500"
                                : "bg-green-600"
                            }`}
                            style={{
                              height: `${Math.max(h.orders ? 10 : 3, (h.orders / maxPeakOrders) * 96)}px`,
                            }}
                            title={`${h.hour}:00 — ${h.orders} orders`}
                          />
                          <span className="text-[9px] text-stone-400">
                            {h.hour}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold">Dish ratings</h2>
                    {ratings.length === 0 ? (
                      <p className="mt-2 text-sm text-stone-600">
                        No ratings yet — customers can rate dishes once their
                        order is served.
                      </p>
                    ) : (
                      <ul className="mt-4 space-y-3">
                        {ratings.map((row) => (
                          <li key={row.item_id} className="flex items-center gap-3 text-sm">
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {row.name}
                            </span>
                            <span className="font-semibold text-amber-700">
                              ★ {row.avg_stars.toFixed(1)}
                            </span>
                            <span className="w-20 shrink-0 text-right text-stone-500">
                              {row.count} rating{row.count === 1 ? "" : "s"}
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

      {showImport ? (
        <MenuImportModal
          outletId={outletId}
          categories={categories}
          items={items}
          onClose={() => setShowImport(false)}
          onImported={loadAll}
        />
      ) : null}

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
