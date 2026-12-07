import { Link } from "react-router-dom";

const STEPS = [
  {
    n: "1",
    title: "Build your menu",
    text: "Add categories and dishes with photos, prices and veg tags. It takes about ten minutes.",
  },
  {
    n: "2",
    title: "Print one QR code",
    text: "Download the QR for your restaurant, print it, and put it on every table.",
  },
  {
    n: "3",
    title: "Update it live",
    text: "Change a price or mark a dish sold out — the menu on every phone updates instantly. No reprinting.",
  },
];

const FEATURES = [
  {
    title: "Free, no watermark",
    text: "One restaurant, unlimited dishes, no monthly fee and no MenuQR branding on your menu.",
  },
  {
    title: "Made for Indian eateries",
    text: "Veg / non-veg / egg marks, spice levels, prices in rupees, bestseller badges.",
  },
  {
    title: "Photos that sell the dish",
    text: "Upload a photo per dish. Photos are compressed on upload so the menu stays fast.",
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
    text: "Customers scan and read. Nothing to download, no account needed.",
  },
];

export default function Home() {
  return (
    <div>
      <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:py-24">
        <p className="text-sm font-semibold tracking-wide text-green-700 uppercase">
          Free QR menus for small eateries
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">
          Your menu, one QR away.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-stone-600">
          Build a digital menu for your cafe, dhaba or food truck. Print one QR
          code for the tables — and never reprint a menu again.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link
            to="/signup"
            className="rounded-lg bg-green-700 px-5 py-3 text-sm font-semibold text-white hover:bg-green-800"
          >
            Create your menu — free
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            Sign in
          </Link>
        </div>
        <p className="mt-4 text-sm text-stone-500">
          No card, no trial clock, no branding on your menu.
        </p>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-16">
        <h2 className="text-center text-2xl font-bold">How it works</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {STEPS.map((step) => (
            <div
              key={step.n}
              className="rounded-xl border border-stone-200 bg-white p-5"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-green-700 text-sm font-bold text-white">
                {step.n}
              </span>
              <h3 className="mt-3 font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-stone-600">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-16">
        <h2 className="text-center text-2xl font-bold">Why MenuQR</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-xl border border-stone-200 bg-white p-5"
            >
              <h3 className="font-semibold">{feature.title}</h3>
              <p className="mt-1 text-sm text-stone-600">{feature.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-20 text-center">
        <div className="rounded-2xl bg-green-700 px-6 py-10 text-white">
          <h2 className="text-2xl font-bold">Put your menu on every table today</h2>
          <p className="mt-2 text-green-100">
            Sign up, build the menu, print the QR. Your customers scan it tonight.
          </p>
          <Link
            to="/signup"
            className="mt-6 inline-block rounded-lg bg-white px-5 py-3 text-sm font-semibold text-green-800 hover:bg-green-50"
          >
            Get started — free
          </Link>
        </div>
      </section>
    </div>
  );
}
