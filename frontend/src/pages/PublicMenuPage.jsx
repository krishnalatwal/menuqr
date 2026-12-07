import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiGet, apiPost } from "../lib/api";
import { formatPaise } from "../lib/format";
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
    <div className="pb-16">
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
                {category.name}
              </button>
            ))}
          </div>
        </div>

        {visibleCategories.length === 0 ? (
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
              <h2 className="text-2xl font-bold">{category.name}</h2>
              <span className="text-sm text-stone-400">
                {category.items.length}{" "}
                {category.items.length === 1 ? "dish" : "dishes"}
              </span>
            </div>
            <div className="mt-2 divide-y divide-stone-200">
              {category.items.map((item) => {
                const expanded = expandedItem === item.id;
                return (
                  <article
                    key={item.id}
                    className={item.in_stock ? "" : "opacity-60"}
                  >
                    <button
                      type="button"
                      className="flex w-full items-start gap-4 py-5 text-left"
                      onClick={() => {
                        setExpandedItem(expanded ? null : item.id);
                        if (!expanded) logItemView(item.id);
                      }}
                    >
                      {item.photo_url ? (
                        <img
                          src={item.photo_url}
                          alt=""
                          className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                        />
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <VegMark veg={item.veg} />
                          <span className="text-base font-semibold">
                            {item.name}
                          </span>
                          {item.bestseller ? (
                            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              Bestseller
                            </span>
                          ) : null}
                        </span>
                        {item.description ? (
                          <span
                            className={`mt-1 block text-sm leading-relaxed text-stone-600 ${
                              expanded ? "" : "line-clamp-2"
                            }`}
                          >
                            {item.description}
                          </span>
                        ) : null}
                        <span className="mt-1.5 flex items-center gap-2 text-xs text-stone-500">
                          <SpiceDots spice={item.spice} />
                          {item.spice > 0 ? <span>Spicy</span> : null}
                        </span>
                        {!item.in_stock ? (
                          <span className="mt-1 block text-xs font-bold text-stone-500">
                            Sold out right now
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-base font-bold">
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
    </div>
  );
}
