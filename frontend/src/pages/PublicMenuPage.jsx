import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { API_BASE, apiGet, apiPost } from "../lib/api";
import { formatPaise, formatPickupTime, PICKUP_SLOTS } from "../lib/format";
import { ErrorBox, SpiceDots, Spinner, VegMark } from "../components/ui";

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className="h-4 w-4 text-stone-400"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9Z" />
    </svg>
  );
}

const ORDER_STEPS = ["placed", "preparing", "ready", "served"];
const STEP_LABELS = {
  placed: "Placed",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
};
const PAYMENT_LABELS = {
  unpaid: "Pay at the counter",
  pending_verification: "Paid by UPI — to verify",
  verified: "Payment verified",
};

function Stepper({ qty, onChange }) {
  if (qty === 0) {
    return (
      <button
        type="button"
        onClick={() => onChange(1)}
        className="rounded-lg bg-green-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-green-800"
      >
        ADD
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-lg border border-green-700 bg-green-50">
      <button
        type="button"
        aria-label="Remove one"
        onClick={() => onChange(qty - 1)}
        className="px-2.5 py-1 text-sm font-bold text-green-800"
      >
        −
      </button>
      <span className="min-w-5 text-center text-sm font-bold text-green-800">
        {qty}
      </span>
      <button
        type="button"
        aria-label="Add one more"
        onClick={() => onChange(qty + 1)}
        className="px-2.5 py-1 text-sm font-bold text-green-800"
      >
        +
      </button>
    </span>
  );
}

function orderTitle(order) {
  if (order.order_type === "takeaway") {
    return `Order #${order.number} · Takeaway${
      order.pickup_time ? ` · ready by ${formatPickupTime(order.pickup_time)}` : ""
    }`;
  }
  return `Order #${order.number} · Table ${order.table_no}`;
}

export default function PublicMenuPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCategory, setActiveCategory] = useState(null);
  const [expandedItem, setExpandedItem] = useState(null);
  const [lang, setLang] = useState("en");
  const loggedItems = useRef(new Set());

  // --- ordering state ---
  const [cart, setCart] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState("dine_in");
  const [pickupMinutes, setPickupMinutes] = useState(30);
  const [tableNo, setTableNo] = useState(searchParams.get("t") || "");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [order, setOrder] = useState(null);
  const [payDone, setPayDone] = useState(false);
  const [upiRef, setUpiRef] = useState("");
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState("");
  // --- Phase 4: coupons + loyalty ---
  const [couponCode, setCouponCode] = useState("");
  const [couponApplied, setCouponApplied] = useState(null);
  const [couponMsg, setCouponMsg] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [loyalty, setLoyalty] = useState(null);
  const [loyaltyBusy, setLoyaltyBusy] = useState(false);
  const [redeemReward, setRedeemReward] = useState(false);
  // --- Phase 4: ratings + feedback (after the order is served) ---
  const [myRatings, setMyRatings] = useState({});
  const [feedbackText, setFeedbackText] = useState("");
  const [ratedDone, setRatedDone] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError("");
    apiGet(`/api/r/${slug}`)
      .then((data) => {
        setMenu(data);
        setActiveCategory(data.categories[0]?.id ?? null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug]);

  // One restaurant view per visit (fire-and-forget).
  useEffect(() => {
    if (!menu) return;
    apiPost(`/api/r/${slug}/view`, {}).catch(() => {});
  }, [menu, slug]);

  // If the tab is refreshed mid-order, bring the tracker back.
  useEffect(() => {
    const savedId = sessionStorage.getItem(`menuqr-order:${slug}`);
    if (!savedId) return;
    apiGet(`/api/r/${slug}/orders/${savedId}`)
      .then((data) => {
        setOrder(data);
        setPayDone(true);
      })
      .catch(() => sessionStorage.removeItem(`menuqr-order:${slug}`));
  }, [slug]);

  // Live order status while the tracker is showing.
  useEffect(() => {
    if (!order || !payDone) return;
    if (order.status === "served" || order.status === "cancelled") return;
    const timer = setInterval(() => {
      apiGet(`/api/r/${slug}/orders/${order.id}`)
        .then(setOrder)
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [order, payDone, slug]);

  // Hindi translations for the EN/HI toggle, keyed by item / category id.
  const translations = useMemo(() => {
    const item = {};
    const cat = {};
    for (const t of menu?.translations ?? []) {
      if (t.item_id) item[t.item_id] = t;
      if (t.category_id) cat[t.category_id] = t;
    }
    return { item, cat };
  }, [menu]);

  const hasTranslations = (menu?.translations ?? []).length > 0;

  const visibleCategories = useMemo(() => {
    if (!menu) return [];
    const q = query.trim().toLowerCase();
    return menu.categories
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => {
          if (vegOnly && item.veg !== "veg") return false;
          if (!q) return true;
          // Search matches English and Hindi names/descriptions alike.
          const hi = translations.item[item.id];
          const hay = [
            item.name,
            item.description || "",
            hi?.name ?? "",
            hi?.description ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        }),
      }))
      .filter((category) => category.items.length > 0);
  }, [menu, query, vegOnly, translations]);

  function displayName(item) {
    if (lang === "hi") {
      const t = translations.item[item.id];
      if (t?.name) return t.name;
    }
    return item.name;
  }

  function displayDescription(item) {
    if (lang === "hi") {
      const t = translations.item[item.id];
      if (t?.description) return t.description;
    }
    return item.description;
  }

  function displayCategoryName(category) {
    if (lang === "hi") {
      const t = translations.cat[category.id];
      if (t?.name) return t.name;
    }
    return category.name;
  }

  // Today's specials, keyed by item id.
  const specialPrices = useMemo(() => {
    const map = {};
    for (const s of menu?.specials ?? []) map[s.item_id] = s.special_price_paise;
    return map;
  }, [menu]);

  // Phase 4: per-dish rating averages, keyed by item id.
  const ratingByItem = useMemo(() => {
    const map = {};
    for (const r of menu?.ratings ?? []) map[r.item_id] = r;
    return map;
  }, [menu]);

  // A dish is sold out when the owner turned it off OR its stock ran out.
  function isSoldOut(item) {
    return !item.in_stock || (item.stock_qty != null && item.stock_qty <= 0);
  }

  const itemNames = useMemo(() => {
    const map = {};
    for (const c of menu?.categories ?? []) {
      for (const i of c.items) map[i.id] = i.name;
    }
    return map;
  }, [menu]);

  function effectivePrice(item) {
    return specialPrices[item.id] ?? item.price_paise;
  }

  function logItemView(itemId) {
    if (loggedItems.current.has(itemId)) return;
    loggedItems.current.add(itemId);
    apiPost(`/api/r/${slug}/view`, { item_id: itemId }).catch(() => {});
  }

  // --- cart ---
  const cartLines = Object.values(cart);
  const cartCount = cartLines.reduce((n, l) => n + l.qty, 0);
  const cartTotal = cartLines.reduce((n, l) => n + l.price_paise * l.qty, 0);

  function addLine(key, line) {
    setCart((c) => {
      const prev = c[key];
      const qty = Math.min(20, (prev?.qty ?? 0) + 1);
      return { ...c, [key]: { ...line, qty } };
    });
  }

  function setLineQty(key, qty) {
    setCart((c) => {
      if (qty <= 0) {
        const next = { ...c };
        delete next[key];
        return next;
      }
      return { ...c, [key]: { ...c[key], qty: Math.min(20, qty) } };
    });
  }

  function setLineNote(key, note) {
    setCart((c) => ({ ...c, [key]: { ...c[key], note } }));
  }

  function addItem(item) {
    addLine(`item:${item.id}`, {
      kind: "item",
      id: item.id,
      // The kitchen sees the name the customer saw (Hindi when toggled).
      name: displayName(item),
      price_paise: effectivePrice(item),
      veg: item.veg,
      note: "",
    });
  }

  function addCombo(combo) {
    addLine(`combo:${combo.id}`, {
      kind: "combo",
      id: combo.id,
      name: combo.name,
      price_paise: combo.price_paise,
      veg: "veg",
      note: "",
      detail: combo.item_ids.map((id) => itemNames[id] ?? "Dish").join(" + "),
    });
  }

  async function placeOrder() {
    setOrderError("");
    if (orderType === "dine_in") {
      const table = parseInt(tableNo, 10);
      if (!Number.isInteger(table) || table < 1 || table > 999) {
        setOrderError("Please enter your table number (1–999).");
        return;
      }
    }
    if (cartLines.length === 0) {
      setOrderError("Your cart is empty.");
      return;
    }
    setPlacing(true);
    try {
      const data = await apiPost(`/api/r/${slug}/orders`, {
        order_type: orderType,
        ...(orderType === "dine_in"
          ? { table_no: parseInt(tableNo, 10) }
          : { pickup_minutes: pickupMinutes }),
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        coupon_code: couponApplied?.code ?? "",
        redeem_reward: redeemReward,
        items: cartLines.map((l) => ({
          ...(l.kind === "item"
            ? { item_id: l.id }
            : { combo_id: l.id }),
          quantity: l.qty,
          note: l.note.trim(),
        })),
      });
      setOrder(data);
      setPayDone(false);
      setUpiRef("");
      setCart({});
      setCartOpen(false);
      setCouponApplied(null);
      setCouponCode("");
      setCouponMsg("");
      setRedeemReward(false);
      setMyRatings({});
      setFeedbackText("");
      setRatedDone(false);
      sessionStorage.setItem(`menuqr-order:${slug}`, data.id);
    } catch (e) {
      setOrderError(e.message || "Could not place the order. Please try again.");
    } finally {
      setPlacing(false);
    }
  }

  async function applyCoupon() {
    const code = couponCode.trim();
    if (!code) return;
    setCouponMsg("");
    setCouponBusy(true);
    try {
      const result = await apiPost(`/api/r/${slug}/coupons/validate`, {
        code,
        subtotal_paise: cartTotal,
      });
      if (result.valid) {
        setCouponApplied(result);
        setCouponMsg(result.message);
      } else {
        setCouponApplied(null);
        setCouponMsg(result.message);
      }
    } catch (e) {
      setCouponMsg(e.message || "Could not check that coupon.");
    } finally {
      setCouponBusy(false);
    }
  }

  async function checkStamps() {
    if (!customerPhone.trim()) return;
    setLoyaltyBusy(true);
    try {
      const data = await apiGet(
        `/api/r/${slug}/loyalty?phone=${encodeURIComponent(customerPhone.trim())}`,
      );
      setLoyalty(data);
    } catch (e) {
      setLoyalty(null);
      setOrderError(e.message || "Could not check your stamps.");
    } finally {
      setLoyaltyBusy(false);
    }
  }

  async function submitRating() {
    const ratings = Object.entries(myRatings).map(([item_id, stars]) => ({
      item_id,
      stars,
    }));
    if (ratings.length === 0 && !feedbackText.trim()) return;
    setRatingBusy(true);
    try {
      if (ratings.length > 0) {
        await apiPost(`/api/r/${slug}/orders/${order.id}/rate`, { ratings });
      }
      if (feedbackText.trim()) {
        const updated = await apiPost(
          `/api/r/${slug}/orders/${order.id}/feedback`,
          { comment: feedbackText.trim() },
        );
        setOrder(updated);
      }
      setRatedDone(true);
    } catch (e) {
      setOrderError(e.message || "Could not save your rating.");
    } finally {
      setRatingBusy(false);
    }
  }

  async function submitUpiRef() {
    if (!upiRef.trim()) {
      setPayDone(true);
      return;
    }
    try {
      const data = await apiPost(
        `/api/r/${slug}/orders/${order.id}/upi-ref`,
        { upi_ref: upiRef.trim() },
      );
      setOrder(data);
    } catch (e) {
      setOrderError(e.message || "Could not save the UPI reference.");
      return;
    }
    setPayDone(true);
  }

  function orderMore() {
    sessionStorage.removeItem(`menuqr-order:${slug}`);
    setOrder(null);
    setPayDone(false);
    setUpiRef("");
  }

  if (loading) return <Spinner />;

  if (error || !menu) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <ErrorBox message={error || "This menu could not be found."} />
        <p className="mt-4 text-sm text-stone-600">
          The link may be wrong, or the restaurant may have removed its menu.
        </p>
        <Link
          to="/"
          className="mt-4 inline-block font-semibold text-green-700 hover:underline"
        >
          ← Back to MenuQR
        </Link>
      </div>
    );
  }

  const { restaurant } = menu;
  const combos = menu.combos ?? [];

  // --- payment step (right after placing the order) ---
  if (order && !payDone) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 pb-16">
        <p className="text-center text-sm font-semibold tracking-wide text-green-700 uppercase">
          Order placed
        </p>
        <h1 className="mt-2 text-center text-3xl font-bold">
          {orderTitle(order)}
        </h1>
        <p className="mt-2 text-center text-sm text-stone-600">
          {order.discount_paise > 0 ? (
            <>
              <span className="text-green-700">
                Coupon {order.coupon_code} saved you{" "}
                {formatPaise(order.discount_paise)}
              </span>
              <br />
            </>
          ) : null}
          Total to pay: <strong className="text-stone-900">{formatPaise(order.total_paise)}</strong>
        </p>

        {restaurant.upi_id && order.upi_pay_link ? (
          <div className="mx-auto mt-8 max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
            <h2 className="text-lg font-bold">Pay with UPI</h2>
            <p className="mt-1 text-sm text-stone-600">
              Scan with any UPI app, or tap the button below.
            </p>
            <img
              src={`${API_BASE}/api/r/${slug}/orders/${order.id}/upi-qr`}
              alt="UPI QR code for this order"
              className="mx-auto mt-5 h-56 w-56 rounded-xl border border-stone-200"
            />
            <a
              href={order.upi_pay_link}
              className="mt-5 block rounded-lg bg-green-700 px-4 py-3 text-sm font-semibold text-white hover:bg-green-800"
            >
              Pay {formatPaise(order.total_paise)} with any UPI app
            </a>
            <div className="mt-5 text-left">
              <label className="block text-sm font-medium text-stone-700">
                UPI transaction reference (optional)
              </label>
              <input
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                placeholder="e.g. 123456789012"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
              />
              <p className="mt-1 text-xs text-stone-500">
                Paste it after paying so the kitchen can confirm your payment.
              </p>
            </div>
            <ErrorBox message={orderError} />
            <button
              type="button"
              onClick={submitUpiRef}
              className="mt-4 w-full rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
            >
              I&rsquo;ve paid — track my order
            </button>
            <button
              type="button"
              onClick={() => setPayDone(true)}
              className="mt-2 w-full text-sm font-medium text-stone-600 hover:text-stone-900"
            >
              I&rsquo;ll pay at the counter instead
            </button>
          </div>
        ) : (
          <div className="mx-auto mt-8 max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
            <h2 className="text-lg font-bold">Pay at the counter</h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">
              This restaurant takes payment at the counter. Your order is
              already with the kitchen.
            </p>
            <button
              type="button"
              onClick={() => setPayDone(true)}
              className="mt-5 w-full rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
            >
              Track my order
            </button>
          </div>
        )}
      </div>
    );
  }

  // --- live order tracker ---
  if (order && payDone) {
    const stepIndex = ORDER_STEPS.indexOf(order.status);
    const cancelled = order.status === "cancelled";
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 pb-16">
        <p className="text-center text-sm font-semibold tracking-wide text-green-700 uppercase">
          {restaurant.name}
        </p>
        <h1 className="mt-2 text-center text-3xl font-bold">
          {orderTitle(order)}
        </h1>

        {cancelled ? (
          <div className="mx-auto mt-6 max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm font-medium text-red-700">
            This order was cancelled. Please speak to the staff if this is a
            mistake.
          </div>
        ) : (
          <ol className="mx-auto mt-8 flex max-w-md items-start justify-between">
            {ORDER_STEPS.map((step, i) => {
              const done = i < stepIndex;
              const current = i === stepIndex;
              return (
                <li key={step} className="flex flex-1 flex-col items-center">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${
                      done
                        ? "bg-green-700 text-white"
                        : current
                          ? "bg-green-100 text-green-800 ring-2 ring-green-700"
                          : "bg-stone-200 text-stone-500"
                    }`}
                  >
                    {done ? "✓" : i + 1}
                  </span>
                  <span
                    className={`mt-2 text-center text-xs font-semibold ${
                      current ? "text-green-800" : "text-stone-500"
                    }`}
                  >
                    {STEP_LABELS[step]}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <div className="mx-auto mt-8 max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Your order</h2>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                order.payment_status === "verified"
                  ? "bg-green-100 text-green-800"
                  : order.payment_status === "pending_verification"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-stone-100 text-stone-600"
              }`}
            >
              {PAYMENT_LABELS[order.payment_status]}
            </span>
          </div>
          <ul className="mt-3 divide-y divide-stone-100">
            {order.items.map((line) => (
              <li key={line.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-semibold">{line.quantity} × </span>
                  {line.name}
                  {line.note ? (
                    <span className="block text-xs text-stone-500">
                      Note: {line.note}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 font-semibold">
                  {formatPaise(line.price_paise * line.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-baseline justify-between border-t border-stone-200 pt-3">
            <span className="text-sm font-semibold">Total</span>
            <span className="text-lg font-bold">{formatPaise(order.total_paise)}</span>
          </div>
          {order.customer_name ? (
            <p className="mt-2 text-xs text-stone-500">
              For {order.customer_name}
              {order.customer_phone ? ` · ${order.customer_phone}` : ""}
            </p>
          ) : null}
        </div>

        {/* Loyalty stamps for this order's phone number. */}
        {order.loyalty_stamps != null && order.reward_dish_name ? (
          <div className="mx-auto mt-4 max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <p className="text-sm font-bold text-amber-900">
              ⭐ {order.loyalty_stamps}{" "}
              {order.loyalty_stamps === 1 ? "stamp" : "stamps"} earned
            </p>
            <p className="mt-1 text-sm text-amber-800">
              {order.reward_available
                ? `You have a free ${order.reward_dish_name} waiting — use it on your next order.`
                : `${Math.max(0, order.reward_every - order.loyalty_stamps)} more served order${order.reward_every - order.loyalty_stamps === 1 ? "" : "s"} until a free ${order.reward_dish_name}.`}
            </p>
            <div className="mt-3 flex gap-1">
              {Array.from({ length: order.reward_every }, (_, i) => i + 1).map((n) => (
                <span
                  key={n}
                  className={`h-2.5 flex-1 rounded-full ${
                    n <= order.loyalty_stamps ? "bg-amber-500" : "bg-amber-200"
                  }`}
                />
              ))}
            </div>
          </div>
        ) : null}

        {/* Rate the dishes + leave feedback, once the order is served. */}
        {order.status === "served" && !cancelled ? (
          ratedDone ? (
            <div className="mx-auto mt-4 max-w-md rounded-2xl border border-green-200 bg-green-50 p-5 text-center shadow-sm">
              <p className="text-sm font-bold text-green-900">
                Thanks for the feedback! 🙏
              </p>
              <p className="mt-1 text-xs text-green-800">
                Your ratings help other customers pick their dishes.
              </p>
            </div>
          ) : (
            <div className="mx-auto mt-4 max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="font-bold">How was your food?</h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Tap the stars for each dish — it helps other customers.
              </p>
              <ul className="mt-3 space-y-3">
                {order.items
                  .filter((line) => line.item_id)
                  .map((line) => (
                    <li
                      key={line.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {line.name}
                      </span>
                      <span className="flex shrink-0 gap-0.5" role="group" aria-label={`Rate ${line.name}`}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              setMyRatings((r) => ({ ...r, [line.item_id]: n }))
                            }
                            aria-label={`${n} star${n > 1 ? "s" : ""}`}
                            className={`text-xl leading-none ${
                              (myRatings[line.item_id] ?? 0) >= n
                                ? "text-amber-500"
                                : "text-stone-300"
                            }`}
                          >
                            ★
                          </button>
                        ))}
                      </span>
                    </li>
                  ))}
              </ul>
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Anything to tell the kitchen? (optional)"
                rows={2}
                className="mt-3 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
              />
              <ErrorBox message={orderError} />
              <button
                type="button"
                onClick={submitRating}
                disabled={ratingBusy}
                className="mt-3 w-full rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
              >
                {ratingBusy ? "Saving…" : "Send rating"}
              </button>
            </div>
          )
        ) : null}

        <div className="mx-auto mt-6 flex max-w-md flex-col gap-2">
          {order.payment_status === "unpaid" && restaurant.upi_id ? (
            <button
              type="button"
              onClick={() => setPayDone(false)}
              className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
            >
              Pay now with UPI
            </button>
          ) : null}
          <button
            type="button"
            onClick={orderMore}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            Order more from the menu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cartCount > 0 ? "pb-28" : "pb-16"}>
      {/* Restaurant header */}
      <header className="bg-green-800 text-white">
        <div className="mx-auto max-w-2xl px-4 py-10 text-center sm:py-12">
          {restaurant.logo_url ? (
            <img
              src={restaurant.logo_url}
              alt={`${restaurant.name} logo`}
              className="mx-auto h-20 w-20 rounded-full border-4 border-white/20 object-cover"
            />
          ) : null}
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
            {restaurant.name}
          </h1>
          {restaurant.address ? (
            <p className="mt-3 text-sm text-green-100">{restaurant.address}</p>
          ) : null}
          {restaurant.hours ? (
            <p className="mt-0.5 text-sm text-green-100">{restaurant.hours}</p>
          ) : null}
          {restaurant.phone ? (
            <a
              href={`tel:${restaurant.phone.replace(/\s/g, "")}`}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-green-800 hover:bg-green-50"
            >
              <PhoneIcon />
              Call {restaurant.phone}
            </a>
          ) : null}
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4">
        {/* Search + filters (sticky) */}
        <div className="sticky top-0 z-10 -mx-4 border-b border-stone-200 bg-stone-50/95 px-4 py-3 backdrop-blur">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes…"
              aria-label="Search dishes"
              className="w-full rounded-full border border-stone-300 bg-white py-2.5 pr-3 pl-10 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
            />
          </div>
          <div className="mt-2.5 flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              aria-pressed={vegOnly}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                vegOnly
                  ? "bg-green-700 text-white"
                  : "border border-stone-300 bg-white text-stone-700"
              }`}
            >
              <VegMark veg="veg" size="sm" />
              Veg only
            </button>
            {hasTranslations ? (
              <span
                className="flex shrink-0 items-center rounded-full border border-stone-300 bg-white p-0.5 text-xs font-semibold"
                role="group"
                aria-label="Menu language"
              >
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  aria-pressed={lang === "en"}
                  className={`rounded-full px-3 py-1 ${lang === "en" ? "bg-green-700 text-white" : "text-stone-700"}`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang("hi")}
                  aria-pressed={lang === "hi"}
                  className={`rounded-full px-3 py-1 ${lang === "hi" ? "bg-green-700 text-white" : "text-stone-700"}`}
                >
                  हिन्दी
                </button>
              </span>
            ) : null}
            {menu.categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => {
                  setActiveCategory(category.id);
                  document
                    .getElementById(`cat-${category.id}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  activeCategory === category.id
                    ? "bg-green-700 text-white"
                    : "border border-stone-300 bg-white text-stone-700"
                }`}
              >
                {displayCategoryName(category)}
              </button>
            ))}
          </div>
        </div>

        {/* Combos */}
        {combos.length > 0 ? (
          <section className="pt-8">
            <div className="flex items-baseline gap-2">
              <h2 className="text-2xl font-bold">Combos</h2>
              <span className="text-sm text-stone-400">save on bundles</span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {combos.map((combo) => {
                const key = `combo:${combo.id}`;
                const qty = cart[key]?.qty ?? 0;
                return (
                  <div
                    key={combo.id}
                    className="rounded-2xl border border-orange-200 bg-orange-50 p-4"
                  >
                    <p className="text-xs font-bold tracking-wide text-orange-700 uppercase">
                      Combo
                    </p>
                    <p className="mt-1 font-bold">{combo.name}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
                      {combo.item_ids
                        .map((id) => itemNames[id] ?? "Dish")
                        .join(" + ")}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-base font-bold">
                        {formatPaise(combo.price_paise)}
                      </span>
                      <Stepper
                        qty={qty}
                        onChange={(n) =>
                          n === 0
                            ? setLineQty(key, 0)
                            : qty === 0
                              ? addCombo(combo)
                              : setLineQty(key, n)
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {visibleCategories.length === 0 && combos.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-lg font-bold">No dishes match that search</p>
            <p className="mt-1 text-sm text-stone-600">
              Try a different word, or switch the veg filter off.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setVegOnly(false);
              }}
              className="mt-5 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
            >
              Clear search
            </button>
          </div>
        ) : null}

        {visibleCategories.map((category) => (
          <section
            key={category.id}
            id={`cat-${category.id}`}
            className="scroll-mt-36 pt-8"
          >
            <div className="flex items-baseline gap-2">
              <h2 className="text-2xl font-bold">{displayCategoryName(category)}</h2>
              <span className="text-sm text-stone-400">
                {category.items.length}{" "}
                {category.items.length === 1 ? "dish" : "dishes"}
              </span>
            </div>
            <div className="mt-2 divide-y divide-stone-200">
              {category.items.map((item) => {
                const expanded = expandedItem === item.id;
                const special = specialPrices[item.id];
                const price = effectivePrice(item);
                const key = `item:${item.id}`;
                const qty = cart[key]?.qty ?? 0;
                const soldOut = isSoldOut(item);
                const rating = ratingByItem[item.id];
                const topRated =
                  rating && rating.avg_stars >= 4.5 && rating.count >= 2;
                return (
                  <article
                    key={item.id}
                    className={soldOut ? "opacity-60" : ""}
                  >
                    <div className="flex items-start gap-4 py-5">
                      {item.photo_url ? (
                        <img
                          src={item.photo_url}
                          alt=""
                          className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-green-50 text-2xl font-bold text-green-800"
                        >
                          {item.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => {
                          setExpandedItem(expanded ? null : item.id);
                          if (!expanded) logItemView(item.id);
                        }}
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          <VegMark veg={item.veg} />
                          <span className="text-base font-semibold">
                            {displayName(item)}
                          </span>
                          {item.bestseller ? (
                            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              Bestseller
                            </span>
                          ) : null}
                          {topRated ? (
                            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              ★ Top rated
                            </span>
                          ) : null}
                          {special !== undefined ? (
                            <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                              Today&rsquo;s special
                            </span>
                          ) : null}
                        </span>
                        {displayDescription(item) ? (
                          <span
                            className={`mt-1 block text-sm leading-relaxed text-stone-600 ${
                              expanded ? "" : "line-clamp-2"
                            }`}
                          >
                            {displayDescription(item)}
                          </span>
                        ) : null}
                        <span className="mt-1.5 flex items-center gap-2 text-xs text-stone-500">
                          <SpiceDots spice={item.spice} />
                          {item.spice > 0 ? <span>Spicy</span> : null}
                          {rating ? (
                            <span className="font-semibold text-amber-700">
                              ★ {rating.avg_stars.toFixed(1)} ({rating.count})
                            </span>
                          ) : null}
                        </span>
                        {soldOut ? (
                          <span className="mt-1 block text-xs font-bold text-stone-500">
                            Sold out right now
                          </span>
                        ) : null}
                      </button>
                      <span className="flex shrink-0 flex-col items-end gap-2">
                        <span className="text-base font-bold">
                          {special !== undefined ? (
                            <>
                              <span className="text-green-700">
                                {formatPaise(price)}
                              </span>{" "}
                              <span className="text-sm font-medium text-stone-400 line-through">
                                {formatPaise(item.price_paise)}
                              </span>
                            </>
                          ) : (
                            formatPaise(price)
                          )}
                        </span>
                        {soldOut ? null : (
                          <Stepper
                            qty={qty}
                            onChange={(n) =>
                              n === 0
                                ? setLineQty(key, 0)
                                : qty === 0
                                  ? addItem(item)
                                  : setLineQty(key, n)
                            }
                          />
                        )}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}

        <footer className="mt-12 border-t border-stone-200 pt-6 text-center text-xs text-stone-400">
          Menu powered by{" "}
          <Link to="/" className="font-semibold text-green-700">
            MenuQR
          </Link>{" "}
          — free QR menus for small eateries.
        </footer>
      </div>

      {/* Cart bar */}
      {cartCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-4">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl bg-green-800 px-4 py-3 text-white shadow-xl">
            <span className="text-sm font-semibold">
              {cartCount} {cartCount === 1 ? "item" : "items"} ·{" "}
              {formatPaise(cartTotal)}
              {orderType === "dine_in"
                ? tableNo
                  ? ` · Table ${tableNo}`
                  : ""
                : ` · Takeaway ${pickupMinutes} min`}
            </span>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="shrink-0 rounded-lg bg-white px-4 py-2 text-sm font-bold text-green-800 hover:bg-green-50"
            >
              View cart
            </button>
          </div>
        </div>
      ) : null}

      {/* Cart drawer */}
      {cartOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setCartOpen(false)}
          />
          <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Your order</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="rounded-lg px-3 py-1.5 text-lg font-bold text-stone-500 hover:bg-stone-100"
              >
                ×
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <span className="mb-1 block text-sm font-medium text-stone-700">
                  How are you ordering?
                </span>
                <span
                  className="flex items-center rounded-lg border border-stone-300 bg-white p-0.5 text-sm font-semibold"
                  role="group"
                  aria-label="Order type"
                >
                  <button
                    type="button"
                    onClick={() => setOrderType("dine_in")}
                    aria-pressed={orderType === "dine_in"}
                    className={`flex-1 rounded-md px-3 py-2 ${
                      orderType === "dine_in" ? "bg-green-700 text-white" : "text-stone-700"
                    }`}
                  >
                    Dine-in
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType("takeaway")}
                    aria-pressed={orderType === "takeaway"}
                    className={`flex-1 rounded-md px-3 py-2 ${
                      orderType === "takeaway" ? "bg-green-700 text-white" : "text-stone-700"
                    }`}
                  >
                    Takeaway
                  </button>
                </span>
              </div>

              {orderType === "dine_in" ? (
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">
                    Table number *
                  </span>
                  <input
                    value={tableNo}
                    onChange={(e) => setTableNo(e.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    placeholder="e.g. 4"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
                  />
                </label>
              ) : (
                <div>
                  <span className="mb-1 block text-sm font-medium text-stone-700">
                    Pickup in
                  </span>
                  <span className="flex gap-2" role="group" aria-label="Pickup time">
                    {PICKUP_SLOTS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setPickupMinutes(mins)}
                        aria-pressed={pickupMinutes === mins}
                        className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
                          pickupMinutes === mins
                            ? "bg-green-700 text-white"
                            : "border border-stone-300 bg-white text-stone-700"
                        }`}
                      >
                        {mins} min
                      </button>
                    ))}
                  </span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">
                    Your name (optional)
                  </span>
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="For the kitchen to call out"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">
                    Phone (optional)
                  </span>
                  <input
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      setLoyalty(null);
                      setRedeemReward(false);
                    }}
                    inputMode="tel"
                    placeholder="So the kitchen can call you"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
                  />
                </label>
              </div>

              {customerPhone.trim() ? (
                <div className="rounded-lg bg-amber-50 px-3 py-2">
                  {loyalty ? (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-amber-900">
                        ⭐ {loyalty.stamps} {loyalty.stamps === 1 ? "stamp" : "stamps"}
                      </span>
                      {loyalty.reward_available && loyalty.reward_dish_name ? (
                        <label className="flex cursor-pointer items-center gap-1.5 font-medium text-amber-900">
                          <input
                            type="checkbox"
                            checked={redeemReward}
                            onChange={(e) => setRedeemReward(e.target.checked)}
                            className="h-4 w-4 accent-green-700"
                          />
                          Use my free {loyalty.reward_dish_name}
                        </label>
                      ) : loyalty.reward_dish_name ? (
                        <span className="text-xs text-amber-800">
                          {Math.max(0, loyalty.reward_every - loyalty.stamps)} more
                          served order{loyalty.reward_every - loyalty.stamps === 1 ? "" : "s"}{" "}
                          until a free {loyalty.reward_dish_name}.
                        </span>
                      ) : null}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={checkStamps}
                      disabled={loyaltyBusy}
                      className="text-sm font-semibold text-amber-800 hover:underline disabled:opacity-50"
                    >
                      {loyaltyBusy ? "Checking…" : "Check my loyalty stamps →"}
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            <ul className="mt-5 divide-y divide-stone-200 border-y border-stone-200">
              {cartLines.map((line) => {
                const key = `${line.kind}:${line.id}`;
                return (
                  <li key={key} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          <VegMark veg={line.veg} size="sm" />
                          {line.name}
                          {line.kind === "combo" ? (
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                              Combo
                            </span>
                          ) : null}
                        </p>
                        {line.detail ? (
                          <p className="mt-0.5 text-xs text-stone-500">
                            {line.detail}
                          </p>
                        ) : null}
                        <p className="mt-0.5 text-xs text-stone-500">
                          {formatPaise(line.price_paise)} each
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <Stepper
                          qty={line.qty}
                          onChange={(n) => setLineQty(key, n)}
                        />
                        <span className="text-sm font-bold">
                          {formatPaise(line.price_paise * line.qty)}
                        </span>
                      </div>
                    </div>
                    <input
                      value={line.note}
                      onChange={(e) => setLineNote(key, e.target.value)}
                      placeholder="Special instructions, e.g. no onion"
                      className="mt-2 w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs outline-none focus:border-green-700"
                    />
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 space-y-1.5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-stone-600">Subtotal</span>
                <span className="font-semibold">{formatPaise(cartTotal)}</span>
              </div>
              {couponApplied ? (
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium text-green-700">
                    Coupon {couponApplied.code}
                    <button
                      type="button"
                      onClick={() => {
                        setCouponApplied(null);
                        setCouponCode("");
                        setCouponMsg("");
                      }}
                      className="ml-2 text-xs font-semibold text-stone-500 hover:text-stone-800"
                    >
                      Remove
                    </button>
                  </span>
                  <span className="font-semibold text-green-700">
                    −{formatPaise(couponApplied.discount_paise)}
                  </span>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold">Total</span>
                <span className="text-xl font-bold">
                  {formatPaise(cartTotal - (couponApplied?.discount_paise ?? 0))}
                </span>
              </div>
              {redeemReward && loyalty?.reward_dish_name ? (
                <p className="text-xs text-amber-800">
                  + a free {loyalty.reward_dish_name} with your stamps — added
                  when you place the order.
                </p>
              ) : null}
            </div>
            <div className="mt-3">
              <div className="flex gap-2">
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Coupon code, e.g. WELCOME10"
                  aria-label="Coupon code"
                  disabled={!!couponApplied}
                  className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm tracking-wide outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20 disabled:bg-stone-50"
                />
                <button
                  type="button"
                  onClick={applyCoupon}
                  disabled={couponBusy || !!couponApplied || !couponCode.trim()}
                  className="shrink-0 rounded-lg border border-green-700 px-4 py-2 text-sm font-semibold text-green-800 hover:bg-green-50 disabled:opacity-50"
                >
                  {couponBusy ? "Checking…" : "Apply"}
                </button>
              </div>
              {couponMsg ? (
                <p
                  className={`mt-1 text-xs ${
                    couponApplied ? "text-green-700" : "text-red-600"
                  }`}
                >
                  {couponMsg}
                </p>
              ) : (
                <p className="mt-1 text-xs text-stone-500">
                  Pay by UPI after placing the order, or pay at the counter.
                </p>
              )}
            </div>
            <ErrorBox message={orderError} />
            <button
              type="button"
              onClick={placeOrder}
              disabled={placing}
              className="mt-4 w-full rounded-lg bg-green-700 px-4 py-3 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-50"
            >
              {placing
                ? "Placing your order…"
                : `Place order · ${formatPaise(cartTotal - (couponApplied?.discount_paise ?? 0))}`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
