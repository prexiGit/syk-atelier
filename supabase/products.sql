-- THE SYK ATELIER — Yojan Store products: table, security (RLS) and photo storage.
-- Run once in Supabase → SQL Editor → New query, after schema.sql. Safe to re-run.
-- It does not touch certificates or existing admins.

-- 1. Products
create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  price         numeric(10,2) not null check (price > 0),                -- selling price in rupees
  mrp           numeric(10,2),                                           -- optional old price, shown struck through
  category      text not null default '' check (char_length(category) <= 60),
  description   text not null default '' check (char_length(description) <= 1500),
  sizes         text not null default '' check (char_length(sizes) <= 120),
  colours       text not null default '' check (char_length(colours) <= 120),
  material      text not null default '' check (char_length(material) <= 120),
  availability  text not null default 'in_stock' check (availability in ('in_stock', 'made_to_order', 'sold_out')),
  photos        text[] not null check (cardinality(photos) between 1 and 4), -- files in the "products" bucket, main photo first
  is_visible    boolean not null default true,
  created_at    timestamptz not null default now(),

  constraint mrp_above_price check (mrp is null or mrp > price)
);

create index if not exists products_visible_idx on public.products (is_visible, created_at desc);

-- 2. Security: visitors read visible products only; admins manage everything.
alter table public.products enable row level security;

revoke all on public.products from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.products to anon;
grant select, insert, update, delete on public.products to authenticated;

drop policy if exists "Visitors read visible products" on public.products;
create policy "Visitors read visible products" on public.products
  for select to anon, authenticated using (is_visible);

drop policy if exists "Admins read all products" on public.products;
create policy "Admins read all products" on public.products
  for select to authenticated using (public.is_admin());

drop policy if exists "Admins add products" on public.products;
create policy "Admins add products" on public.products
  for insert to authenticated with check (public.is_admin());

drop policy if exists "Admins edit products" on public.products;
create policy "Admins edit products" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins delete products" on public.products;
create policy "Admins delete products" on public.products
  for delete to authenticated using (public.is_admin());

-- 3. Photos: PUBLIC bucket (anyone can open a photo by its link), only admins can add or remove files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Admins list product photos" on storage.objects;
create policy "Admins list product photos" on storage.objects
  for select to authenticated using (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins upload product photos" on storage.objects;
create policy "Admins upload product photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins delete product photos" on storage.objects;
create policy "Admins delete product photos" on storage.objects
  for delete to authenticated using (bucket_id = 'products' and public.is_admin());

-- 4. Let the website's API see the new table straight away.
notify pgrst, 'reload schema';
