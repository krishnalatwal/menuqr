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

-- ---------------------------------------------------------------------- RLS

alter table public.restaurants enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.menu_views enable row level security;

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
