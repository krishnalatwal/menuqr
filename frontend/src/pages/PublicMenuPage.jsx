import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiGet, apiPost } from "../lib/api";
import { formatPaise } from "../lib/format";
import { ErrorBox, SpiceDots, Spinner, VegMark } from "../components/ui";

export default function PublicMenuPage() {
  const { slug } = useParams();
  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCategory, setActiveCategory] = useState(null);
  const [expandedItem, setExpandedItem] = useState(null);
  const loggedItems = useRef(new Set());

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

  const visibleCategories = useMemo(() => {
    if (!menu) return [];
    const q = query.trim().toLowerCase();
    return menu.categories
      .map((category) => ({
        ...category,
        items: category.items.filter((item) => {
          if (vegOnly && item.veg !== "veg") return false;
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            (item.description || "").toLowerCase().includes(q)
          );
        }),
      }))
      .filter((category) => category.items.length > 0);
  }, [menu, query, vegOnly]);

  function logItemView(itemId) {
    if (loggedItems.current.has(itemId)) return;
    loggedItems.current.add(itemId);
    apiPost(`/api/r/${slug}/view`, { item_id: itemId }).catch(() => {});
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

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16">
      <header className="py-8 text-center">
        {restaurant.logo_url ? (
          <img
            src={restaurant.logo_url}
            alt={`${restaurant.name} logo`}
            className="mx-auto h-16 w-16 rounded-full object-cover"
          />
        ) : null}
        <h1 className="mt-3 text-3xl font-bold">{restaurant.name}</h1>
        {restaurant.address ? (
          <p className="mt-1 text-sm text-stone-600">{restaurant.address}</p>
        ) : null}
        {restaurant.hours ? (
          <p className="text-sm text-stone-600">{restaurant.hours}</p>
        ) : null}
        {restaurant.phone ? (
          <p className="text-sm text-stone-600">Call: {restaurant.phone}</p>
        ) : null}
      </header>

      <div className="sticky top-0 z-10 -mx-4 bg-stone-50/95 px-4 py-3 backdrop-blur">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search dishes…"
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20"
        />
        <div className="mt-2 flex items-center gap-2 overflow-x-auto">
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold">
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => setVegOnly(e.target.checked)}
              className="h-3.5 w-3.5 accent-green-700"
            />
            Veg only
          </label>
          {menu.categories.map((category) => (
            <button
              key={category.id}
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
              {category.name}
            </button>
          ))}
        </div>
      </div>

      {visibleCategories.length === 0 ? (
        <p className="py-12 text-center text-sm text-stone-600">
          No dishes match that search. Try a different word, or switch the veg
          filter off.
        </p>
      ) : null}

      {visibleCategories.map((category) => (
        <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-32 pt-6">
          <h2 className="text-xl font-bold">{category.name}</h2>
          <div className="mt-3 space-y-3">
            {category.items.map((item) => {
              const expanded = expandedItem === item.id;
              return (
                <article
                  key={item.id}
                  className={`rounded-xl border border-stone-200 bg-white p-3 ${
                    item.in_stock ? "" : "opacity-60"
                  }`}
                >
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 text-left"
                    onClick={() => {
                      setExpandedItem(expanded ? null : item.id);
                      if (!expanded) logItemView(item.id);
                    }}
                  >
                    {item.photo_url ? (
                      <img
                        src={item.photo_url}
                        alt=""
                        className="h-20 w-20 shrink-0 rounded-lg object-cover"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <VegMark veg={item.veg} />
                        <span className="truncate font-semibold">{item.name}</span>
                        {item.bestseller ? (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                            Bestseller
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 flex items-center gap-2 text-xs text-stone-500">
                        <SpiceDots spice={item.spice} />
                        {item.spice > 0 ? <span>Spicy</span> : null}
                      </span>
                      {item.description && expanded ? (
                        <span className="mt-1 block text-sm text-stone-600">
                          {item.description}
                        </span>
                      ) : null}
                      {!item.in_stock ? (
                        <span className="mt-1 block text-xs font-semibold text-stone-500">
                          Sold out right now
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-bold">
                      {formatPaise(item.price_paise)}
                    </span>
                  </button>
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
  );
}
