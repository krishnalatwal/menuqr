-- MenuQR schema — run this in the Supabase SQL editor
-- (Dashboard -> SQL Editor -> New query -> paste -> Run).
-- Run it once, on a fresh project. It is safe to re-run: every statement
-- uses IF NOT EXISTS / DROP POLICY IF EXISTS.
--
-- Tables use the app's own ids (uuid PKs). Auth lives in Supabase Auth
-- (auth.users); restaurants.owner_id points at the owner's Auth user id.
-- Row Level Security is ON for every table. The FastAPI backend connects as
-- the postgres role (which bypasses RLS) and enforces ownership itself from
-- the verified JWT; RLS is the second line of defence for any direct
-- Supabase-client access (e.g. photo uploads from the browser).

-- ------------------------------------------------------------------ tables

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id),
  slug text not null unique,
  name text not null,
  logo_url text not null default '',
  address text not null default '',
  hours text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now()
);
-- Phase 2: the owner's UPI ID for direct customer payments (no gateway).
alter table public.restaurants
  add column if not exists upi_id text not null default '';

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_categories_restaurant
  on public.categories (restaurant_id, sort_order);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  name text not null,
  description text not null default '',
  price_paise integer not null default 0 check (price_paise >= 0),
  photo_url text not null default '',
  veg text not null default 'veg' check (veg in ('veg', 'non-veg', 'egg')),
  spice integer not null default 0 check (spice >= 0 and spice <= 3),
  bestseller boolean not null default false,
  in_stock boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_items_category
  on public.items (category_id, sort_order);

create table if not exists public.menu_views (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  item_id uuid references public.items (id) on delete set null,
  viewed_at timestamptz not null default now()
);
create index if not exists idx_views_restaurant_time
  on public.menu_views (restaurant_id, viewed_at);

-- ------------------------------------------------------- Phase 2: ordering
-- Dine-in orders placed from the public menu (no customer account).
-- Prices are snapshotted per order line, so later menu edits never rewrite
-- an order's total. `number` is the short per-restaurant sequence shown on
-- kitchen tickets (#12). payment_status tracks UPI: a customer who pastes a
-- UPI ref moves the order to pending_verification until the owner confirms.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  number integer not null default 0,
  table_no integer,
  customer_name text not null default '',
  customer_phone text not null default '',
  status text not null default 'placed'
    check (status in ('placed', 'preparing', 'ready', 'served', 'cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending_verification', 'verified')),
  total_paise integer not null default 0 check (total_paise >= 0),
  upi_ref text not null default '',
  created_at timestamptz not null default now(),
  unique (restaurant_id, number)
);
create index if not exists idx_orders_restaurant_time
  on public.orders (restaurant_id, created_at desc);
create index if not exists idx_orders_restaurant_status
  on public.orders (restaurant_id, status);

-- Fixed-price bundles of 2–3 dishes, shown as one card on the public menu.
-- (Created before order_items: order_items has a FK to combos.)
create table if not exists public.combos (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null,
  item_ids jsonb not null default '[]'::jsonb,
  price_paise integer not null default 0 check (price_paise >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_combos_restaurant
  on public.combos (restaurant_id);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  item_id uuid references public.items (id) on delete set null,
  combo_id uuid references public.combos (id) on delete set null,
  name text not null,
  price_paise integer not null default 0 check (price_paise >= 0),
  quantity integer not null default 1 check (quantity >= 1 and quantity <= 20),
  note text not null default ''
);
create index if not exists idx_order_items_order
  on public.order_items (order_id);

-- Today's special price for one dish. One row per item; `date` is the
-- YYYY-MM-DD day it applies to. A special counts only when active and the
-- date is today.
create table if not exists public.specials (
  item_id uuid primary key references public.items (id) on delete cascade,
  special_price_paise integer not null default 0 check (special_price_paise >= 0),
  active boolean not null default true,
  date text not null default ''
);

-- ------------------------------------------------------ Phase 3: run it real
-- `whatsapp_number` on restaurants: the owner's WhatsApp number for free
-- wa.me new-order alerts. Owner-only (never returned on the public menu).
alter table public.restaurants
  add column if not exists whatsapp_number text not null default '';

-- Kitchen staff: a name + a salted PIN hash per outlet. Staff are NOT
-- Supabase Auth users; the backend checks the PIN and issues a short-lived
-- signed token that only opens the ticket-board endpoints.
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null,
  role text not null default 'kitchen' check (role in ('kitchen')),
  pin_hash text not null default '',
  pin_salt text not null default '',
  created_at timestamptz not null default now(),
  unique (restaurant_id, name)
);
create index if not exists idx_staff_restaurant
  on public.staff (restaurant_id);

-- Hindi (or other language) names/descriptions for dishes and categories.
-- Exactly one of item_id / category_id is set. One row per target + lang.
create table if not exists public.menu_translations (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.items (id) on delete cascade,
  category_id uuid references public.categories (id) on delete cascade,
  lang text not null default 'hi',
  name text not null default '',
  description text not null default '',
  created_at timestamptz not null default now(),
  check (num_nonnulls(item_id, category_id) = 1),
  unique (item_id, lang),
  unique (category_id, lang)
);
create index if not exists idx_translations_item
  on public.menu_translations (item_id);
create index if not exists idx_translations_category
  on public.menu_translations (category_id);

-- ------------------------------------------------- Phase 4: run the floor
-- Stock on hand per dish (null = unlimited, as before). At 0 the dish is
-- sold out. The backend decrements it inside the order transaction.
alter table public.items
  add column if not exists stock_qty integer
  check (stock_qty is null or stock_qty >= 0);

-- Dine-in / takeaway on orders, the coupon used and the discount given,
-- and the customer's feedback after the order is served.
alter table public.orders
  add column if not exists order_type text not null default 'dine_in'
  check (order_type in ('dine_in', 'takeaway'));
alter table public.orders
  add column if not exists pickup_time text not null default '';
alter table public.orders
  add column if not exists coupon_code text not null default '';
alter table public.orders
  add column if not exists discount_paise integer not null default 0
  check (discount_paise >= 0);
alter table public.orders
  add column if not exists feedback text not null default '';

-- The loyalty reward dish for an outlet + how many served orders earn it.
alter table public.restaurants
  add column if not exists reward_item_id uuid
  references public.items (id) on delete set null;
alter table public.restaurants
  add column if not exists reward_every integer not null default 5
  check (reward_every >= 1 and reward_every <= 20);

-- Dish ratings: one per (order, dish); re-rating updates the same row.
create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  stars integer not null check (stars >= 1 and stars <= 5),
  created_at timestamptz not null default now(),
  unique (order_id, item_id)
);
create index if not exists idx_ratings_item
  on public.ratings (item_id);

-- Discount codes for one outlet. discount_type percent (value 1–100) or
-- flat (value in paise). expires_at is a YYYY-MM-DD date; '' = never.
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  code text not null,
  discount_type text not null default 'percent'
    check (discount_type in ('percent', 'flat')),
  value integer not null default 10 check (value >= 1),
  min_order_paise integer not null default 0 check (min_order_paise >= 0),
  expires_at text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, code)
);
create index if not exists idx_coupons_restaurant
  on public.coupons (restaurant_id);

-- Loyalty stamps, one row per customer phone number per outlet.
create table if not exists public.loyalty (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  phone text not null,
  stamps integer not null default 0 check (stamps >= 0),
  rewards_earned integer not null default 0 check (rewards_earned >= 0),
  created_at timestamptz not null default now(),
  unique (restaurant_id, phone)
);
create index if not exists idx_loyalty_restaurant
  on public.loyalty (restaurant_id, stamps desc);

-- ---------------------------------------------------------------------- RLS

alter table public.restaurants enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.menu_views enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.combos enable row level security;
alter table public.specials enable row level security;
alter table public.staff enable row level security;
alter table public.menu_translations enable row level security;
alter table public.ratings enable row level security;
alter table public.coupons enable row level security;
alter table public.loyalty enable row level security;

-- restaurants: the owner has full access to their own row; anyone (even
-- logged-out visitors) may read restaurants so the public menu works.
drop policy if exists "owner full access" on public.restaurants;
create policy "owner full access" on public.restaurants
  for all to authenticated using (owner_id = auth.uid());

drop policy if exists "public read" on public.restaurants;
create policy "public read" on public.restaurants
  for select to anon, authenticated using (true);

-- categories: owner access through the restaurant; public read.
drop policy if exists "owner full access" on public.categories;
create policy "owner full access" on public.categories
  for all to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = categories.restaurant_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists "public read" on public.categories;
create policy "public read" on public.categories
  for select to anon, authenticated using (true);

-- items: owner access through category -> restaurant; public read.
drop policy if exists "owner full access" on public.items;
create policy "owner full access" on public.items
  for all to authenticated using (
    exists (
      select 1
      from public.categories c
      join public.restaurants r on r.id = c.restaurant_id
      where c.id = items.category_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists "public read" on public.items;
create policy "public read" on public.items
  for select to anon, authenticated using (true);

-- menu_views: anyone may log a view; only the owning owner may read them.
drop policy if exists "anyone may log a view" on public.menu_views;
create policy "anyone may log a view" on public.menu_views
  for insert to anon, authenticated with check (true);

drop policy if exists "owner may read views" on public.menu_views;
create policy "owner may read views" on public.menu_views
  for select to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = menu_views.restaurant_id and r.owner_id = auth.uid()
    )
  );

-- orders: customers place orders through the API (the backend connects as
-- postgres and enforces ownership itself); anyone may insert an order, but
-- only the owning owner may read or change them. A customer reads their own
-- order's status through the API, which checks the order id.
drop policy if exists "anyone may place an order" on public.orders;
create policy "anyone may place an order" on public.orders
  for insert to anon, authenticated with check (true);

drop policy if exists "owner full access" on public.orders;
create policy "owner full access" on public.orders
  for all to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = orders.restaurant_id and r.owner_id = auth.uid()
    )
  );

-- order_items: same split as orders — insertable by anyone placing an
-- order, readable only by the owner.
drop policy if exists "anyone may add order lines" on public.order_items;
create policy "anyone may add order lines" on public.order_items
  for insert to anon, authenticated with check (true);

drop policy if exists "owner full access" on public.order_items;
create policy "owner full access" on public.order_items
  for all to authenticated using (
    exists (
      select 1
      from public.orders o
      join public.restaurants r on r.id = o.restaurant_id
      where o.id = order_items.order_id and r.owner_id = auth.uid()
    )
  );

-- combos: owner access; public read (they are shown on the public menu).
drop policy if exists "owner full access" on public.combos;
create policy "owner full access" on public.combos
  for all to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = combos.restaurant_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists "public read" on public.combos;
create policy "public read" on public.combos
  for select to anon, authenticated using (true);

-- specials: owner access through item -> category -> restaurant; public
-- read (special prices are shown on the public menu).
drop policy if exists "owner full access" on public.specials;
create policy "owner full access" on public.specials
  for all to authenticated using (
    exists (
      select 1
      from public.items i
      join public.categories c on c.id = i.category_id
      join public.restaurants r on r.id = c.restaurant_id
      where i.id = specials.item_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists "public read" on public.specials;
create policy "public read" on public.specials
  for select to anon, authenticated using (true);

-- staff: owner-only (kitchen staff never touch Supabase directly; the
-- backend checks the PIN and issues its own short-lived token).
drop policy if exists "owner full access" on public.staff;
create policy "owner full access" on public.staff
  for all to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = staff.restaurant_id and r.owner_id = auth.uid()
    )
  );

-- menu_translations: owner access (through item/category -> restaurant);
-- public read (the Hindi menu is shown on the public menu).
drop policy if exists "owner full access" on public.menu_translations;
create policy "owner full access" on public.menu_translations
  for all to authenticated using (
    exists (
      select 1
      from public.items i
      join public.categories c on c.id = i.category_id
      join public.restaurants r on r.id = c.restaurant_id
      where i.id = menu_translations.item_id and r.owner_id = auth.uid()
    )
    or exists (
      select 1
      from public.categories c
      join public.restaurants r on r.id = c.restaurant_id
      where c.id = menu_translations.category_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists "public read" on public.menu_translations;
create policy "public read" on public.menu_translations
  for select to anon, authenticated using (true);

-- ratings: owner access; public read (averages are shown on the menu).
drop policy if exists "owner full access" on public.ratings;
create policy "owner full access" on public.ratings
  for all to authenticated using (
    exists (
      select 1
      from public.orders o
      join public.restaurants r on r.id = o.restaurant_id
      where o.id = ratings.order_id and r.owner_id = auth.uid()
    )
  );

drop policy if exists "public read" on public.ratings;
create policy "public read" on public.ratings
  for select to anon, authenticated using (true);

-- coupons: owner-only (codes are a discount — they are not listed
-- publicly; customers type them in at checkout).
drop policy if exists "owner full access" on public.coupons;
create policy "owner full access" on public.coupons
  for all to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = coupons.restaurant_id and r.owner_id = auth.uid()
    )
  );

-- loyalty: owner-only (phone numbers + stamp counts are private).
drop policy if exists "owner full access" on public.loyalty;
create policy "owner full access" on public.loyalty
  for all to authenticated using (
    exists (
      select 1 from public.restaurants r
      where r.id = loyalty.restaurant_id and r.owner_id = auth.uid()
    )
  );

-- ------------------------------------------------------- photo storage
-- Food photos live in the public bucket "menu-photos". The frontend uploads
-- straight to this bucket with the owner's Supabase session (the backend
-- never sees the file). If the bucket already exists, the insert below is a
-- no-op. Public read so the menu page can show photos without signing URLs.

insert into storage.buckets (id, name, public)
values ('menu-photos', 'menu-photos', true)
on conflict (id) do nothing;

drop policy if exists "public read photos" on storage.objects;
create policy "public read photos" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'menu-photos');

drop policy if exists "owners upload photos" on storage.objects;
create policy "owners upload photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-photos');

drop policy if exists "owners manage their photos" on storage.objects;
create policy "owners manage their photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'menu-photos');

drop policy if exists "owners delete photos" on storage.objects;
create policy "owners delete photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-photos');
