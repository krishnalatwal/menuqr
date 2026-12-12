import { useCallback, useEffect, useRef, useState } from "react";
import {
  apiPost,
  clearStaffSession,
  getStaffSession,
  setStaffSession,
  staffApi,
} from "../lib/api";
import { formatPaise, formatPickupTime } from "../lib/format";
import { ErrorBox, Field, inputClass, PrimaryButton, Spinner } from "../components/ui";

const STATUS_LABELS = {
  placed: "Placed",
  preparing: "Preparing",
  ready: "Ready",
};

const STATUS_STYLES = {
  placed: "bg-amber-100 text-amber-800",
  preparing: "bg-blue-100 text-blue-800",
  ready: "bg-green-100 text-green-800",
};

function nextStep(order) {
  if (order.status === "placed") return ["preparing", "Start preparing"];
  if (order.status === "preparing") return ["ready", "Mark ready"];
  return null;
}

export default function KitchenBoardPage() {
  const [session, setSession] = useState(() => getStaffSession());
  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // First-seen timestamps: an order is "new" for 60s after it first shows up.
  const seenAt = useRef({});

  const loadOrders = useCallback(async () => {
    try {
      const list = await staffApi("/api/staff/orders");
      for (const order of list) {
        if (!seenAt.current[order.id]) seenAt.current[order.id] = Date.now();
      }
      setOrders(list);
      setError("");
    } catch (e) {
      if (e.status === 401) {
        // Session expired or staff removed — back to the login form.
        clearStaffSession();
        setSession(null);
        setOrders([]);
      } else {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    setLoading(true);
    loadOrders();
    const timer = setInterval(loadOrders, 5000);
    return () => clearInterval(timer);
  }, [session, loadOrders]);

  // Tick the clock (and the "new" highlight) once a second.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function login(event) {
    event.preventDefault();
    setError("");
    setLoginBusy(true);
    try {
      const result = await apiPost("/api/staff/login", {
        slug: slug.trim().toLowerCase(),
        name: name.trim(),
        pin,
      });
      setStaffSession(result);
      setSession(result);
    } catch (e) {
      setError("That login didn't work — check the outlet link, your name and your PIN.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function advance(order, status) {
    try {
      await staffApi(`/api/staff/orders/${order.id}`, {
        method: "PATCH",
        body: { status },
      });
      loadOrders();
    } catch (e) {
      setError(e.message);
    }
  }

  function signOut() {
    clearStaffSession();
    setSession(null);
    setOrders([]);
    seenAt.current = {};
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-green-700 text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-7 w-7" aria-hidden="true">
              <path d="M4 17h16" />
              <path d="M6 17a6 6 0 0 1 12 0" />
              <path d="M12 11V9M10 9h4" />
            </svg>
          </span>
          <h1 className="mt-4 text-2xl font-bold">Kitchen board</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-stone-600">
            Sign in with your outlet&rsquo;s link, your name and your PIN.
            This login only sees live kitchen tickets — nothing else.
          </p>
        </div>
        <form
          onSubmit={login}
          className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          <div className="space-y-4">
            <Field
              label="Outlet link"
              hint="The part after /r/ on the menu link, e.g. masala-house."
            >
              <input
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={inputClass}
                placeholder="masala-house"
                autoCapitalize="off"
              />
            </Field>
            <Field label="Your name">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                placeholder="Ravi"
              />
            </Field>
            <Field label="PIN">
              <input
                required
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
                className={inputClass}
                placeholder="••••"
              />
            </Field>
          </div>
          <ErrorBox message={error} />
          <PrimaryButton type="submit" disabled={loginBusy} className="mt-6 w-full py-2.5">
            {loginBusy ? "Signing in…" : "Open the board"}
          </PrimaryButton>
          <p className="mt-3 text-center text-xs text-stone-500">
            No account? Ask the restaurant owner to add you in the dashboard
            under Staff.
          </p>
        </form>
      </div>
    );
  }

  const isNew = (order) => Date.now() - (seenAt.current[order.id] ?? 0) < 60000;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">
            {session.restaurant_name} — Kitchen
          </h1>
          <p className="mt-0.5 text-sm text-stone-500">
            Signed in as {session.staff_name} · refreshes every 5 seconds ·{" "}
            {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </p>
        </div>
        <button
          onClick={signOut}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          Sign out
        </button>
      </div>

      <ErrorBox message={error} />

      {loading && orders.length === 0 ? (
        <div className="mt-8">
          <Spinner />
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <p className="text-xl font-bold">No live orders</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-stone-600">
            New orders will appear here on their own — leave this page open
            all day.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {orders.map((order) => {
            const [nextStatus, nextLabel] = nextStep(order) ?? [];
            return (
              <div
                key={order.id}
                className={`rounded-2xl border-2 bg-white p-5 shadow-sm sm:p-6 ${
                  isNew(order)
                    ? "border-green-600 ring-2 ring-green-200"
                    : "border-stone-900"
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-3xl font-black">
                    #{order.number} ·{" "}
                    {order.order_type === "takeaway"
                      ? "Takeaway"
                      : `Table ${order.table_no}`}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLES[order.status]}`}
                  >
                    {STATUS_LABELS[order.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-stone-500">
                  {new Date(order.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {order.customer_name ? ` · ${order.customer_name}` : ""}
                  {order.order_type === "takeaway" && order.pickup_time ? (
                    <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                      Ready by {formatPickupTime(order.pickup_time)}
                    </span>
                  ) : null}
                  {isNew(order) ? (
                    <span className="ml-2 rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      NEW
                    </span>
                  ) : null}
                </p>
                <ul className="mt-4 space-y-2 text-base">
                  {order.items.map((line) => (
                    <li key={line.id}>
                      <span className="font-bold">{line.quantity} × </span>
                      {line.name}
                      {line.note ? (
                        <span className="block text-sm font-semibold text-orange-700">
                          Note: {line.note}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex items-baseline justify-between border-t border-stone-100 pt-3 text-lg">
                  <span className="font-semibold">Total</span>
                  <span className="font-bold">{formatPaise(order.total_paise)}</span>
                </div>
                {nextLabel ? (
                  <button
                    type="button"
                    onClick={() => advance(order, nextStatus)}
                    className="mt-4 w-full rounded-xl bg-green-700 py-3 text-base font-bold text-white hover:bg-green-800"
                  >
                    {nextLabel}
                  </button>
                ) : (
                  <p className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-center text-sm font-semibold text-green-800">
                    ✓ Ready — waiting to be served
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
