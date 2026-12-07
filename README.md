# MenuQR — free QR menus for small eateries

A cafe, dhaba, food truck or cloud kitchen builds a digital menu, prints one
QR code for the tables, and customers scan it to see the live menu on their
phone. Change a price or mark a dish sold out and the menu updates instantly
— no reprinting, ever. Free, no watermark, built around how Indian eateries
work (veg tags, spice levels, prices in rupees).

This is the restaurant-owner side of food: Crave is the customer's ordering
app, MenuQR is the restaurant's tool.

## What it does (Phase 1)

- Owner sign-up / login with Supabase Auth (email + password); one owner,
  one restaurant
- Restaurant profile: name, logo, address, hours, phone, and a unique slug —
  the public menu lives at `/r/{slug}`
- Menu builder: categories and dishes with photos, descriptions, prices,
  veg / non-veg / egg, spice level 0–3, bestseller badge, in-stock toggle,
  and up/down ordering
- Public menu page: mobile-first, category nav, search, veg-only filter,
  dish photos, sold-out state
- QR code per restaurant (PNG, from the backend) with a download button for
  printing
- Light analytics: views per day (last 14 days) and most-viewed dishes
- Landing page explaining the product

Phase 2 (later): order from the table + UPI payment, WhatsApp ordering,
daily specials, multiple outlets, Hindi/English menus.

## Stack — all free, no card

| Piece | Tech | Free tier |
| --- | --- | --- |
| Frontend | React 19 + Vite + Tailwind v4 | Vercel Hobby |
| Backend | FastAPI + SQLAlchemy | Render free |
| Data + auth + photos | Supabase (Postgres, Auth, Storage) | Supabase free |
| QR codes | `qrcode` (Python, open-source) | — |

The backend never uses the Supabase service-role / secret key. Owner JWTs are
verified against Supabase's JWKS endpoint.

## Project layout

```
menuqr/
├── README.md            # this file
├── schema.sql           # Supabase DDL + RLS + storage bucket (run once)
├── render.yaml          # Render free-tier backend service
├── backend/             # FastAPI (main.py, auth.py, models.py, routes_*.py)
│   ├── requirements.txt
│   ├── .env.example
│   └── test_smoke.py    # backend smoke tests (no Supabase needed)
└── frontend/            # React + Vite (src/pages, src/lib, src/components)
    ├── vercel.json      # SPA fallback so /r/:slug loads directly
    └── .env.example
```

## Setup — what Krishna needs to do

### 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) → New project. Any name
   (e.g. `menuqr`), any region (closest is Mumbai / `ap-south-1`).
2. Save the **database password** somewhere safe — you need it for the
   connection string.
3. From the project dashboard, note down:
   - **Project URL** — Project Settings → API → Project URL
     (looks like `https://<project-ref>.supabase.co`)
   - **Anon key** — Project Settings → API → `anon` `public` key
   - **Database password** — the one you set at project creation

### 2. Run the schema

1. Supabase dashboard → **SQL Editor** → New query.
2. Paste the whole of `schema.sql` and press **Run**.
3. This creates `restaurants`, `categories`, `items`, `menu_views` with Row
   Level Security on every table, plus the public `menu-photos` storage
   bucket and its policies. If any statement reports "already exists", that
   part is fine — the script is safe to re-run.

### 3. Backend env vars

Copy `backend/.env.example` to `backend/.env` and fill in:

```
SUPABASE_URL=https://<project-ref>.supabase.co
DATABASE_URL=<redacted>
PUBLIC_BASE_URL=http://localhost:5173   # later: the Vercel frontend URL
```

The pooler (port **6543**, user `postgres.<project-ref>`) is required — the
direct database host is IPv6-only and Render's free tier cannot reach IPv6.

### 4. Frontend env vars

Copy `frontend/.env.example` to `frontend/.env` and fill in:

```
VITE_API_URL=http://localhost:8000      # later: the Render backend URL
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your anon key>
```

The anon key is safe to ship in the frontend. Never put the service-role
key anywhere in this repo.

## Run it locally

```bash
# Backend (needs Python 3.11+)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in the values above
uvicorn main:app --reload   # http://localhost:8000

# Frontend (needs Node 20+)
cd frontend
npm install
cp .env.example .env   # fill in the values above
npm run dev            # http://localhost:5173
```

Without any `.env` at all, the backend still runs on a local SQLite file
(`menuqr.db`) so the API can be explored; owner routes answer 503 until
`SUPABASE_URL` is set, because auth cannot be verified without it.

Backend smoke tests (no Supabase needed):

```bash
cd backend
python test_smoke.py
```

## End-to-end tests

Playwright tests run against the live deployment — landing, auth,
dashboard, public menu and the API. See
[`e2e/README.md`](e2e/README.md) for how to run them:

```bash
cd e2e
npm install
npx playwright install chromium
npm test
```

## Deploy (all free)

**Backend — Render**

1. Push this repo to GitHub, then in the Render dashboard → New → Web
   Service → pick the repo. Or use the `render.yaml` blueprint.
2. Set the environment variables in the Render dashboard:
   `SUPABASE_URL`, `DATABASE_URL` (pooler, port 6543), `PUBLIC_BASE_URL`
   (the Vercel frontend URL), `CORS_ORIGINS` (the same frontend URL).
3. Render's free tier sleeps after inactivity; the frontend fires a wake-up
   call to `/health` on load, so the first visit may take ~30 seconds.

**Frontend — Vercel**

1. Vercel dashboard → Add New → Project → import the repo. Root directory:
   `frontend/`. Framework: Vite.
2. Set the environment variables: `VITE_API_URL` (the Render backend URL),
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. `frontend/vercel.json` rewrites all routes to `index.html`, so `/r/:slug`
   loads directly.
4. New Vercel projects have SSO/deployment protection ON by default — switch
   it off in Project Settings → Deployment Protection after the first deploy,
   or visitors will see a Vercel login page instead of the site.
5. Once the frontend URL is known, set `PUBLIC_BASE_URL` on the backend to
   it (Render dashboard → Environment) so QR codes point at the live menu.

## API

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| GET | `/health` | — | Liveness check |
| GET | `/api/r/{slug}` | — | Public menu (restaurant + categories + items) |
| POST | `/api/r/{slug}/view` | — | Log a menu/item view (`{item_id?}`) |
| GET | `/api/r/{slug}/qr` | — | QR code PNG for the public menu URL |
| GET | `/api/restaurants/me` | Owner | Own restaurant profile (404 if none yet) |
| PUT | `/api/restaurants/me` | Owner | Create or update the profile (slug auto-made from the name) |
| GET/POST | `/api/restaurants/me/categories` | Owner | List / create categories |
| PUT/DELETE | `/api/restaurants/me/categories/{id}` | Owner | Rename / delete a category |
| POST | `/api/restaurants/me/categories/{id}/move` | Owner | Move up/down (`{direction}`) |
| GET/POST | `/api/restaurants/me/items` | Owner | List (optionally `?category_id=`) / create items |
| PUT/DELETE | `/api/restaurants/me/items/{id}` | Owner | Update / delete an item |
| POST | `/api/restaurants/me/items/{id}/move` | Owner | Move up/down (`{direction}`) |
| GET | `/api/restaurants/me/analytics` | Owner | Views per day (14d) + most-viewed dishes |

Owner routes take the Supabase access token as a `Bearer` token. Prices are
in paise (integer) everywhere in the API; the frontend shows rupees.
