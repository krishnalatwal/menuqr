import { Link } from "react-router-dom";

// Fixed decorative QR-style mark (same motif as the sign-in brand panel).
const QR_CELLS = [
  1, 1, 1, 0, 1, 0, 1,
  1, 0, 1, 0, 0, 1, 1,
  1, 1, 1, 1, 0, 1, 0,
  0, 0, 1, 0, 1, 0, 1,
  1, 0, 1, 1, 1, 0, 0,
  0, 1, 0, 1, 0, 1, 1,
  1, 1, 0, 0, 1, 1, 1,
];

function QrMark({ dark = false }) {
  return (
    <div
      aria-hidden="true"
      className="grid w-24 grid-cols-7 gap-[3px]"
    >
      {QR_CELLS.map((filled, i) => (
        <span
          key={i}
          className={`aspect-square rounded-[2px] ${
            filled
              ? dark
                ? "bg-green-800"
                : "bg-white"
              : dark
                ? "bg-green-800/15"
                : "bg-white/15"
          }`}
        />
      ))}
    </div>
  );
}

// Indian veg / non-veg mark: a square with a filled dot inside.
function VegMark({ veg }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center border-2 ${
        veg ? "border-green-700" : "border-amber-800"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          veg ? "bg-green-700" : "bg-amber-800"
        }`}
      />
    </span>
  );
}

const SAMPLE_DISHES = [
  {
    name: "Masala Dosa",
    desc: "Crisp dosa, potato masala, chutney",
    price: "₹120",
    veg: true,
    tag: "Bestseller",
    tile: "M",
    tileClass: "bg-amber-100 text-amber-800",
  },
  {
    name: "Paneer Butter Masala",
    desc: "Paneer in a rich tomato-butter gravy",
    price: "₹220",
    veg: true,
    tag: null,
    tile: "P",
    tileClass: "bg-orange-100 text-orange-800",
  },
  {
    name: "Chicken Biryani",
    desc: "Hyderabadi style, raita on the side",
    price: "₹260",
    veg: false,
    tag: null,
    tile: "C",
    tileClass: "bg-rose-100 text-rose-800",
  },
  {
    name: "Filter Coffee",
    desc: "Strong, frothy, South Indian style",
    price: "₹40",
    veg: true,
    tag: null,
    tile: "F",
    tileClass: "bg-stone-200 text-stone-700",
  },
];

function PhoneMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      {/* soft halo behind the phone */}
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-full bg-green-100/70 blur-2xl"
      />
      <div className="relative flex items-end justify-center gap-4">
        {/* QR card beside the phone — no overlap, nothing hidden */}
        <div className="mb-8 hidden shrink-0 rounded-2xl border border-stone-200 bg-white p-3 shadow-lg sm:block">
          <QrMark dark />
          <p className="mt-2 text-center text-[11px] font-semibold text-stone-700">
            Scan to preview
          </p>
          <p className="text-center text-[10px] text-stone-400">
            menuqr.app/r/masala-house
          </p>
        </div>
        <div className="w-full max-w-[320px] rounded-[2.5rem] border-[10px] border-stone-900 bg-white shadow-2xl shadow-stone-300">
          <div className="overflow-hidden rounded-[1.9rem]">
            {/* notch */}
            <div className="flex justify-center bg-stone-900 pb-1">
              <span className="h-4 w-24 rounded-b-xl bg-stone-900" />
            </div>
            <div className="px-4 pt-2 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-base font-bold text-stone-900">
                  Masala House
                </p>
                <p className="text-[11px] text-stone-500">
                  Indiranagar · Open till 10:30 pm
                </p>
              </div>
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-800">
                Open now
              </span>
            </div>

            <div className="mt-3 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-400">
              Search dishes…
            </div>

            <div className="mt-3 flex gap-1.5">
              <span className="rounded-full bg-green-700 px-2.5 py-1 text-[11px] font-semibold text-white">
                All
              </span>
              <span className="rounded-full border border-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-600">
                South Indian
              </span>
              <span className="rounded-full border border-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-600">
                North Indian
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {SAMPLE_DISHES.map((dish) => (
                <div key={dish.name} className="flex items-center gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg font-bold ${dish.tileClass}`}
                  >
                    {dish.tile}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-tight font-semibold text-stone-900">
                      <VegMark veg={dish.veg} />
                      <span className="min-w-0 truncate">{dish.name}</span>
                      {dish.tag ? (
                        <span className="shrink-0 rounded bg-orange-100 px-1 py-px text-[9px] font-bold tracking-wide text-orange-800 uppercase">
                          {dish.tag}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-stone-500">
                      {dish.desc}
                    </p>
                  </div>
                  <span className="text-[13px] font-bold text-stone-900">
                    {dish.price}
                  </span>
                </div>
              ))}
            </div>

            <p className="mt-4 border-t border-stone-100 pt-3 text-center text-[11px] text-stone-400">
              No app to install — this is what a customer sees
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
  );
}

const STEPS = [
  {
    n: "01",
    title: "Build your menu",
    text: "Add categories and dishes with photos, prices and veg tags. About ten minutes, start to finish.",
  },
  {
    n: "02",
    title: "Print one QR code",
    text: "Download the QR for your restaurant, print it, and put it on every table.",
  },
  {
    n: "03",
    title: "Update it live",
    text: "Change a price or mark a dish sold out — the menu on every phone updates instantly. No reprinting.",
  },
];

const FEATURES = [
  {
    title: "Free, no watermark",
    text: "One restaurant, unlimited dishes, no monthly fee — and no MenuQR branding on your customers' menu.",
  },
  {
    title: "Made for Indian eateries",
    text: "Veg / non-veg / egg marks, spice levels, prices in rupees, bestseller badges.",
  },
  {
    title: "Photos that sell the dish",
    text: "Upload a photo per dish. Photos are compressed on upload so the menu stays fast on any phone.",
  },
  {
    title: "Search and veg filter",
    text: "Customers find what they want — search by name, or show veg dishes only.",
  },
  {
    title: "See what gets viewed",
    text: "A simple dashboard shows views per day and your most-viewed dishes.",
  },
  {
    title: "No app to install",
    text: "Customers scan and read. Nothing to download, no account needed, works on any phone.",
  },
];

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-green-700"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:py-20 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold tracking-wide text-green-700 uppercase">
            Free QR menus for small eateries
          </p>
          <h1 className="mt-4 text-4xl leading-[1.08] font-bold tracking-tight text-stone-900 sm:text-5xl lg:text-6xl">
            Your menu,
            <br />
            one QR away.
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-stone-600">
            Build a digital menu for your cafe, dhaba or food truck. Print one
            QR code for the tables — and never reprint a menu again.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/signup"
              className="rounded-lg bg-green-700 px-6 py-3 text-sm font-semibold text-white hover:bg-green-800"
            >
              Create your menu — free
            </Link>
            <Link
              to="/login"
              className="rounded-lg border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Sign in
            </Link>
          </div>
          <p className="mt-4 text-sm text-stone-500">
            No card, no trial clock, no branding on your menu.
          </p>
          <p className="mt-8 flex items-center gap-2 text-sm text-stone-500">
            <CheckIcon />
            Live in minutes — your customers can scan it tonight.
          </p>
        </div>
        <PhoneMockup />
      </section>

      {/* How it works */}
      <section className="border-y border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <p className="text-sm font-semibold tracking-wide text-green-700 uppercase">
            How it works
          </p>
          <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
            Three steps, no printing press.
          </h2>
          <div className="relative mt-10 grid gap-10 sm:grid-cols-3 sm:gap-6">
            <div
              aria-hidden="true"
              className="absolute top-5 right-[16%] left-[16%] hidden border-t-2 border-dashed border-stone-300 sm:block"
            />
            {STEPS.map((step) => (
              <div key={step.n} className="relative">
                <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-green-700 text-sm font-bold text-white">
                  {step.n.slice(1)}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-stone-600">
                  {step.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why MenuQR */}
      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1fr_1.4fr] lg:py-20">
        <div>
          <p className="text-sm font-semibold tracking-wide text-green-700 uppercase">
            Why MenuQR
          </p>
          <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
            Built for the way Indian eateries actually work.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-stone-600">
            No subscriptions, no branding slapped on your menu, nothing your
            customers have to install. Just the menu, on their phone, always
            up to date.
          </p>
        </div>
        <ul className="divide-y divide-stone-200 border-y border-stone-200">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="flex gap-3 py-5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-100">
                <CheckIcon />
              </span>
              <div>
                <h3 className="font-semibold">{feature.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-stone-600">
                  {feature.text}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Coming soon */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="flex flex-col gap-4 rounded-2xl border border-orange-200 bg-orange-50 px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold tracking-wide text-orange-800 uppercase">
              Coming soon
            </p>
            <h3 className="mt-1 text-lg font-bold">
              Next up: order from the table.
            </h3>
            <p className="mt-1 max-w-xl text-sm text-stone-600">
              Customers add dishes, pick a table number, and pay by UPI — no
              payment gateway, no commission. The kitchen sees the ticket the
              moment it&rsquo;s placed.
            </p>
          </div>
          <Link
            to="/signup"
            className="shrink-0 rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800"
          >
            Be ready for it
          </Link>
        </div>
      </section>

      {/* Free forever */}
      <section className="mx-auto max-w-3xl px-4 pb-16 text-center">
        <p className="text-5xl font-bold tracking-tight text-stone-900 sm:text-6xl">
          ₹0<span className="text-green-700">.</span>
        </p>
        <p className="mt-3 text-lg font-semibold">Free. Forever.</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone-600">
          One restaurant, unlimited dishes, unlimited scans. No card on file,
          no trial that runs out, no watermark on your menu.
        </p>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="flex flex-col items-start justify-between gap-8 rounded-2xl bg-green-800 px-6 py-10 text-white sm:px-10 lg:flex-row lg:items-center">
          <div>
            <h2 className="max-w-md text-2xl leading-tight font-bold sm:text-3xl">
              Put your menu on every table today.
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-green-100">
              Sign up, build the menu, print the QR. Your customers scan it
              tonight.
            </p>
            <Link
              to="/signup"
              className="mt-6 inline-block rounded-lg bg-white px-5 py-3 text-sm font-semibold text-green-800 hover:bg-green-50"
            >
              Get started — free
            </Link>
          </div>
          <div className="hidden shrink-0 items-center gap-4 lg:flex">
            <p className="max-w-[160px] text-right text-xs leading-relaxed text-green-200">
              Free forever. No card, no watermark, no monthly fee.
            </p>
            <QrMark />
          </div>
        </div>
      </section>
    </div>
  );
}
