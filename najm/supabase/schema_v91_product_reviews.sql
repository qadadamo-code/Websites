-- v91: product reviews for stores. A visitor writes a review; it waits until the owner approves it, so nothing a
-- stranger types shows on the site by itself. A review that carries the reference of a real paid or cash-on-delivery
-- order containing that product is marked verified. Additive only.
create table if not exists public.najm_product_reviews (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 160),
  product text not null check (char_length(product) between 1 and 120),
  name text not null check (char_length(name) between 1 and 60),
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 800),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  verified boolean not null default false,
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists najm_product_reviews_list on public.najm_product_reviews (project_id, status, created_at desc);
create unique index if not exists najm_product_reviews_once on public.najm_product_reviews (project_id, key, ref) where ref is not null;
alter table public.najm_product_reviews enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_product_reviews' and policyname = 'najm_product_reviews_rw') then
    create policy najm_product_reviews_rw on public.najm_product_reviews for all to authenticated
      using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));
  end if;
end $$;
revoke all on public.najm_product_reviews from anon, authenticated;
grant select, update, delete on public.najm_product_reviews to authenticated;

create or replace function public.najm_review_add(p_slug text, p_key text, p_product text, p_name text, p_rating int, p_body text, p_ref text)
returns text language plpgsql security definer set search_path = public as $$
declare pid uuid; k text := left(btrim(coalesce(p_key, '')), 160); r text := nullif(left(btrim(coalesce(p_ref, '')), 40), ''); ok boolean := false;
begin
  select id into pid from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if pid is null then return 'off'; end if;
  if k = '' or btrim(coalesce(p_product, '')) = '' or btrim(coalesce(p_name, '')) = '' or p_rating is null or p_rating < 1 or p_rating > 5 then return 'bad'; end if;
  if (select count(*) from najm_product_reviews where project_id = pid and status = 'pending' and created_at > now() - interval '1 day') >= 60
     or (select count(*) from najm_product_reviews where project_id = pid) >= 5000 then return 'limit'; end if;
  if r is not null then
    select exists (select 1 from najm_pay_orders o, jsonb_array_elements(o.items) i
      where o.project_id = pid and o.ref = r and o.status in ('paid', 'cod')
        and lower(regexp_replace(btrim(i->>'name'), '\s+', ' ', 'g')) = k) into ok;
    if not ok then r := null; end if;
    if ok and exists (select 1 from najm_product_reviews where project_id = pid and key = k and ref = r) then return 'twice'; end if;
  end if;
  insert into najm_product_reviews(project_id, key, product, name, rating, body, verified, ref)
  values (pid, k, left(btrim(p_product), 120), left(btrim(p_name), 60), p_rating, left(btrim(coalesce(p_body, '')), 800), ok, r);
  return 'ok';
end $$;

create or replace function public.najm_reviews_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'product', c.product, 'name', c.name, 'rating', c.rating, 'body', c.body,
      'verified', c.verified, 'at', c.created_at) order by c.created_at desc), '[]'::jsonb)
  from (select rv.* from najm_product_reviews rv join najm_projects p on p.id = rv.project_id
        where p.slug = lower(p_slug) and p.published and p.archived_at is null and rv.status = 'approved'
        order by rv.created_at desc limit 300) c
$$;
revoke execute on function public.najm_review_add(text, text, text, text, int, text, text) from public;
revoke execute on function public.najm_reviews_public(text) from public;
grant execute on function public.najm_review_add(text, text, text, text, int, text, text) to anon, authenticated;
grant execute on function public.najm_reviews_public(text) to anon, authenticated;
