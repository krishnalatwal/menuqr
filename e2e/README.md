# MenuQR — end-to-end tests (Playwright)

Runs against the **live** deployment (Vercel frontend + Render backend +
Supabase project). The tests create real data — fresh test owners with
unique emails and unique restaurant slugs per run — and delete the
categories/items they create where the UI allows it, so reruns never
collide with earlier runs.

## Run

```bash
cd e2e
npm install
npx playwright install chromium
npm test
```

## Environment variables

| Variable | Default | What it does |
| --- | --- | --- |
| `PLAYWRIGHT_BASE_URL` | `https://menuqr-krishnalatwalofficial-3604s-projects.vercel.app` | Frontend under test |
| `MENUQR_API_URL` | `https://menuqr-gs0r.onrender.com` | Backend under test |

No credentials are needed: the suite signs up fresh test owners through
the UI (`e2e+<unique>@menuqr.dev`) with a generated password. No
service-role key is used anywhere, and no secrets are committed.

Optional: `MENUQR_TEST_EMAIL` / `MENUQR_TEST_PASSWORD` are recognised as
a future extension (reuse one pre-made account instead of signing up fresh
users); the suite currently signs up fresh users and ignores them.

## Layout

- `playwright.config.js` — serial run (`workers: 1`, the tests share one
  backend), 60s test timeout, screenshots on failure, trace on retry.
  Projects: `chromium` (desktop 1280x720, all specs) and `mobile`
  (Pixel 7 viewport, public-menu specs only). `firefox` and
  `mobile-firefox` are the same coverage for proxied environments where
  the egress proxy rejects Chromium's CONNECT (run with
  `npx playwright test --project=firefox`).
- `global-setup.js` — wakes the Render free-tier backend (it sleeps after
  inactivity; the first request can take 30–60s) before the tests start.
- `helpers/auth.js` — sign-up / sign-in / sign-out through the UI, reading
  the Supabase access token out of localStorage, and the restaurant
  setup-form helpers.
- `helpers/seed.js` — seeding through the backend API with the owner's
  token (used by the public-menu specs; the dashboard specs cover the
  same creates through the UI).
- `tests/landing.spec.js` — home page, title, nav links, hero CTA.
- `tests/auth.spec.js` — sign-up (happy path + validation + duplicate
  email), log-in (happy path + wrong password), logged-out redirect,
  log out.
- `tests/dashboard.spec.js` — restaurant setup, profile edit, categories
  (add / rename / reorder / delete), dishes (add with all fields / edit /
  sold-out toggle / reorder / delete), QR tab, analytics tab.
- `tests/public-menu.spec.js` — public menu rendering, search, veg-only
  filter, sold-out state, dish expand, unknown slug, QR PNG endpoint.
- `tests/api.spec.js` — backend endpoints without auth (health, 404s,
  401s) via Playwright's APIRequestContext.

## Notes

- Tests create real test accounts and restaurants in the live Supabase
  project. They are named `e2e+…@menuqr.dev` / `E2E Bistro …` /
  `e2e-diner-…` so they are easy to spot (and delete) in the Supabase
  dashboard under Authentication → Users and in the `restaurants` table.
- The dashboard spec deletes the dishes and categories it creates at the
  end of its run; the public-menu spec deletes its seeded category (which
  deletes its dishes). The test-owner accounts themselves are left in
  Supabase Auth — one per run, harmless, and deletable from the dashboard.
- If sign-up shows the "check your email" notice instead of landing on
  the dashboard, email confirmation is on in Supabase Auth settings. The
  suite needs confirmation off (or a pre-confirmed account) to run the
  authenticated specs.
- **Supabase email rate limit (seen 2026-12-07):** the free tier's built-in
  mailer allows only a few confirmation emails per hour. If sign-up fails
  with `email rate limit exceeded`, wait for the window to reset (up to an
  hour) and re-run — it is not an app bug. Turning email confirmation off
  in Supabase Auth settings removes the dependency entirely, and is the
  recommended setup for running this suite repeatedly.
