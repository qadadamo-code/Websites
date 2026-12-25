-- v89 (20 Dec 2026): product catalogue. Additive only: one new table and one new read function.
-- A store that fills this table gets its prices from here: the published page shows them and the checkout charges them.
-- A store with no rows keeps working exactly as before (prices are checked against the published page).
-- Options are a flat list [{"label":"Red / L","price":250}] ; the label is what the visitor picks, price is optional.
create table if not exists public.najm_products (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 160),
  name text not null check (char_length(name) between 1 and 120),
  sku text check (sku is null or char_length(sku) <= 60),
  price numeric(12,2) not null check (price > 0 and price <= 500000),
  compare_at numeric(12,2) check (compare_at is null or (compare_at > 0 and compare_at <= 500000)),
  image text check (image is null or char_length(image) <= 500),
  category text check (category is null or char_length(category) <= 80),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, key)
);
alter table public.najm_products enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_products' and policyname = 'najm_products_rw') then
    create policy najm_products_rw on public.najm_products for all
      using (najm_owns(project_id) or najm_member_edits(project_id))
      with check (najm_owns(project_id) or najm_member_edits(project_id));
  end if;
end $$;
revoke all on public.najm_products from anon;
grant select, insert, update, delete on public.najm_products to authenticated;

-- Public: the catalogue of a published site (names and prices are what the site shows anyway). Hidden products
-- come back with their key only, so the site and the checkout can refuse them.
create or replace function public.najm_catalog_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(case when c.active then jsonb_build_object('key', c.key, 'name', c.name, 'price', c.price, 'compare_at', c.compare_at,
      'image', c.image, 'category', c.category, 'sku', c.sku, 'options', c.options, 'active', true)
    else jsonb_build_object('key', c.key, 'active', false) end order by c.sort, c.name), '[]'::jsonb)
  from (select pr.* from najm_products pr join najm_projects p on p.id = pr.project_id
        where p.slug = lower(p_slug) and p.published and p.archived_at is null order by pr.sort, pr.name limit 500) c
$$;
revoke execute on function public.najm_catalog_public(text) from public;
grant execute on function public.najm_catalog_public(text) to anon, authenticated;
