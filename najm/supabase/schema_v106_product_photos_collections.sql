-- v106 (26 Dec 2026): several photos per product and product collections. Additive only.
-- images: up to 8 https links, the first is the main photo (the older single `image` column stays and is kept in step).
-- collections: up to 10 names such as "عروض الشتاء"; a product can sit in several. Existing products get empty lists.
alter table public.najm_products add column if not exists images jsonb not null default '[]'::jsonb;
alter table public.najm_products add column if not exists collections jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'najm_products_images_ok') then
    alter table public.najm_products add constraint najm_products_images_ok check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 8 and pg_column_size(images) <= 6000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'najm_products_collections_ok') then
    alter table public.najm_products add constraint najm_products_collections_ok check (jsonb_typeof(collections) = 'array' and jsonb_array_length(collections) <= 10 and pg_column_size(collections) <= 1200);
  end if;
end $$;

create or replace function public.najm_catalog_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(case when c.active then jsonb_build_object('key', c.key, 'name', c.name, 'price', c.price, 'compare_at', c.compare_at,
      'image', c.image, 'images', c.images, 'collections', c.collections, 'category', c.category, 'sku', c.sku, 'options', c.options, 'active', true)
    else jsonb_build_object('key', c.key, 'active', false) end order by c.sort, c.name), '[]'::jsonb)
  from (select pr.* from najm_products pr join najm_projects p on p.id = pr.project_id
        where p.slug = lower(p_slug) and p.published and p.archived_at is null order by pr.sort, pr.name limit 500) c
$$;
revoke execute on function public.najm_catalog_public(text) from public;
grant execute on function public.najm_catalog_public(text) to anon, authenticated;
