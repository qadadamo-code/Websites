-- v35 (11 Dec 2026): NAJM store. Store settings (cash on delivery, tax, delivery zones, minimum order), coupons,
-- stock per product, order amounts (subtotal, discount, delivery, tax), fulfilment status with tracking, cash-on-
-- delivery orders, stock taken on paid or COD orders with a low-stock notice, and a sales report.

create table if not exists public.najm_store (
  project_id uuid primary key references public.najm_projects(id) on delete cascade,
  cod boolean not null default false,
  tax_rate numeric not null default 0 check (tax_rate >= 0 and tax_rate <= 30),
  tax_included boolean not null default true,
  min_order numeric not null default 0 check (min_order >= 0),
  zones jsonb not null default '[]'::jsonb,
  low_stock int not null default 3 check (low_stock between 0 and 1000),
  updated_at timestamptz not null default now()
);
alter table public.najm_store enable row level security;
drop policy if exists najm_store_rw on public.najm_store;
create policy najm_store_rw on public.najm_store for all using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));

create table if not exists public.najm_site_coupons (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{2,30}$'),
  kind text not null default 'percent' check (kind in ('percent', 'fixed', 'shipping')),
  value numeric not null default 0 check (value >= 0),
  min_total numeric not null default 0,
  max_uses int,
  used int not null default 0,
  once_per_phone boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (project_id, code)
);
alter table public.najm_site_coupons enable row level security;
drop policy if exists najm_site_coupons_rw on public.najm_site_coupons;
create policy najm_site_coupons_rw on public.najm_site_coupons for all using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));

create table if not exists public.najm_site_coupon_uses (
  coupon_id bigint not null references public.najm_site_coupons(id) on delete cascade,
  ref text not null,
  phone text,
  at timestamptz not null default now(),
  primary key (coupon_id, ref)
);
alter table public.najm_site_coupon_uses enable row level security;

create table if not exists public.najm_stock (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  key text not null,
  name text not null,
  sku text,
  qty int not null default 0,
  track boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (project_id, key)
);
alter table public.najm_stock enable row level security;
drop policy if exists najm_stock_rw on public.najm_stock;
create policy najm_stock_rw on public.najm_stock for all using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));

alter table public.najm_pay_orders add column if not exists subtotal numeric;
alter table public.najm_pay_orders add column if not exists discount numeric not null default 0;
alter table public.najm_pay_orders add column if not exists shipping numeric not null default 0;
alter table public.najm_pay_orders add column if not exists tax numeric not null default 0;
alter table public.najm_pay_orders add column if not exists coupon text;
alter table public.najm_pay_orders add column if not exists zone text;
alter table public.najm_pay_orders add column if not exists fulfillment text not null default 'new';
alter table public.najm_pay_orders add column if not exists tracking text;
alter table public.najm_pay_orders add column if not exists carrier text;
alter table public.najm_pay_orders add column if not exists stock_taken boolean not null default false;
alter table public.najm_pay_orders drop constraint if exists najm_pay_orders_status_check;
alter table public.najm_pay_orders add constraint najm_pay_orders_status_check check (status in ('pending', 'paid', 'failed', 'cod'));
alter table public.najm_pay_orders drop constraint if exists najm_pay_orders_fulfillment_check;
alter table public.najm_pay_orders add constraint najm_pay_orders_fulfillment_check check (fulfillment in ('new', 'preparing', 'shipped', 'delivered', 'cancelled'));
drop policy if exists najm_pay_orders_member on public.najm_pay_orders;
create policy najm_pay_orders_member on public.najm_pay_orders for select using (najm_member_edits(project_id));

-- Server: what a checkout needs for one published site: store settings, Paymob on/off, the coupon asked for and stock rows.
create or replace function public.najm_store_site(p_secret text, p_slug text, p_coupon text, p_keys text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p najm_projects; s najm_store; c najm_site_coupons;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return null; end if;
  select * into s from najm_store where project_id = p.id;
  if coalesce(p_coupon, '') <> '' then select * into c from najm_site_coupons where project_id = p.id and code = upper(trim(p_coupon)); end if;
  return jsonb_build_object('project_id', p.id, 'html', p.html, 'name', p.name,
    'store', case when s.project_id is null then null else jsonb_build_object('cod', s.cod, 'tax_rate', s.tax_rate, 'tax_included', s.tax_included, 'min_order', s.min_order, 'zones', s.zones) end,
    'pay', najm_pay_enabled(p_slug),
    'coupon', case when c.id is null then null else jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'min_total', c.min_total, 'max_uses', c.max_uses, 'used', c.used,
      'once_per_phone', c.once_per_phone, 'starts_at', c.starts_at, 'ends_at', c.ends_at, 'enabled', c.enabled) end,
    'stock', coalesce((select jsonb_object_agg(key, qty) from najm_stock where project_id = p.id and track and key = any(coalesce(p_keys, '{}'))), '{}'::jsonb));
end $$;
revoke execute on function public.najm_store_site(text, text, text, text[]) from public;
grant execute on function public.najm_store_site(text, text, text, text[]) to anon, authenticated;

-- Public: does this site take cash on delivery?
create or replace function public.najm_store_cod(p_slug text) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from najm_projects p join najm_store s on s.project_id = p.id where p.slug = lower(p_slug) and p.published and p.archived_at is null and s.cod)
$$;
grant execute on function public.najm_store_cod(text) to anon, authenticated;

-- Takes stock for an order once (items carry "key" = the normalized product name) and leaves a low-stock notice.
create or replace function public.najm_store_take(p_order bigint) returns void
language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders; it jsonb; low int; st najm_stock; cid bigint;
begin
  select * into o from najm_pay_orders where id = p_order for update;
  if o.id is null or o.stock_taken then return; end if;
  select coalesce((select low_stock from najm_store where project_id = o.project_id), 3) into low;
  for it in select * from jsonb_array_elements(o.items) loop
    update najm_stock set qty = greatest(qty - greatest(coalesce((it->>'qty')::int, 1), 1), 0), updated_at = now()
      where project_id = o.project_id and key = it->>'key' and track returning * into st;
    if st.key is not null and st.qty <= low then
      perform najm_notify(o.owner, 'stock', left('مخزون منخفض: ' || st.name, 120), 'باقي ' || st.qty || ' فقط من ' || st.name, '/p/' || o.project_id::text || '?tab=store');
    end if;
    st := null;
  end loop;
  if o.coupon is not null then
    update najm_site_coupons set used = used + 1 where project_id = o.project_id and code = o.coupon returning id into cid;
    if cid is not null then insert into najm_site_coupon_uses(coupon_id, ref, phone) values (cid, o.ref, o.customer->>'phone') on conflict do nothing; end if;
  end if;
  update najm_pay_orders set stock_taken = true where id = o.id;
end $$;
revoke execute on function public.najm_store_take(bigint) from public, anon, authenticated;

-- Server: place an order. Card orders wait for Paymob; cash-on-delivery orders are confirmed now and land in the owner's orders.
-- Stock and coupon limits are checked again here, inside the database, so two buyers can't take the last piece twice.
create or replace function public.najm_store_place(p_secret text, p_slug text, p_ref text, p_items jsonb, p_amounts jsonb, p_customer jsonb, p_coupon text, p_zone text, p_method text, p_verified boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p najm_projects; n int; it jsonb; bad text[] := '{}'; have int; c najm_site_coupons; oid bigint; tot numeric := (p_amounts->>'total')::numeric;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_method not in ('card', 'cod') then raise exception 'bad method'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then raise exception 'not found'; end if;
  if p_method = 'cod' and not najm_store_cod(p_slug) then return jsonb_build_object('error', 'cod_off'); end if;
  select count(*) into n from najm_pay_orders where project_id = p.id and created_at > now() - interval '10 minutes';
  if n >= 30 then return jsonb_build_object('error', 'rate'); end if;
  if pg_column_size(p_items) > 14000 or pg_column_size(p_customer) > 2000 then raise exception 'too large'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select qty into have from najm_stock where project_id = p.id and key = it->>'key' and track for update;
    if have is not null and have < greatest(coalesce((it->>'qty')::int, 1), 1) then bad := bad || (it->>'name'); end if;
    have := null;
  end loop;
  if array_length(bad, 1) > 0 then return jsonb_build_object('error', 'stock', 'bad', to_jsonb(bad)); end if;
  if coalesce(p_coupon, '') <> '' then
    select * into c from najm_site_coupons where project_id = p.id and code = p_coupon for update;
    if c.id is null or not c.enabled or (c.max_uses is not null and c.used >= c.max_uses) or (c.starts_at is not null and now() < c.starts_at) or (c.ends_at is not null and now() > c.ends_at)
      or (c.once_per_phone and exists (select 1 from najm_site_coupon_uses u where u.coupon_id = c.id and u.phone = p_customer->>'phone')) then
      return jsonb_build_object('error', 'coupon');
    end if;
  end if;
  insert into najm_pay_orders(ref, project_id, owner, items, total, customer, verified, status, method, subtotal, discount, shipping, tax, coupon, zone)
  values (p_ref, p.id, p.owner, p_items, tot, p_customer, coalesce(p_verified, false), case when p_method = 'cod' then 'cod' else 'pending' end, case when p_method = 'cod' then 'cod' end,
    (p_amounts->>'subtotal')::numeric, coalesce((p_amounts->>'discount')::numeric, 0), coalesce((p_amounts->>'shipping')::numeric, 0), coalesce((p_amounts->>'tax')::numeric, 0), nullif(p_coupon, ''), nullif(left(coalesce(p_zone, ''), 60), ''))
  returning id into oid;
  if p_method = 'cod' then
    perform najm_store_take(oid);
    insert into najm_events(project_id, owner, type, data, total)
    values (p.id, p.owner, 'order', jsonb_build_object('paid', false, 'cod', true, 'ref', p_ref, 'method', 'cod', 'verified', coalesce(p_verified, false), 'items', p_items,
      'name', p_customer->>'name', 'phone', p_customer->>'phone', 'email', p_customer->>'email', 'address', p_customer->>'address', 'notes', p_customer->>'notes',
      'zone', p_zone, 'coupon', nullif(p_coupon, ''), 'discount', p_amounts->'discount', 'shipping', p_amounts->'shipping', 'tax', p_amounts->'tax'), tot);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.najm_store_place(text, text, text, jsonb, jsonb, jsonb, text, text, text, boolean) from public;
grant execute on function public.najm_store_place(text, text, text, jsonb, jsonb, jsonb, text, text, text, boolean) to anon, authenticated;

-- Paid card orders also take stock and count the coupon (same body as v30, plus that one step and the customer email).
create or replace function public.najm_pay_mark(p_secret text, p_ref text, p_success boolean, p_amount_cents bigint, p_txn text, p_method text, p_order text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null then return jsonb_build_object('error', 'none'); end if;
  if o.status = 'paid' then return jsonb_build_object('status', 'paid', 'new', false); end if;
  if o.status = 'cod' then return jsonb_build_object('status', 'mismatch', 'new', false); end if;
  if o.paymob_order is not null and coalesce(p_order, '') <> o.paymob_order then
    return jsonb_build_object('status', 'mismatch', 'new', false);
  end if;
  if coalesce(p_txn, '') = '' or exists (select 1 from najm_pay_orders x where x.txn_id = p_txn and x.status = 'paid' and x.id <> o.id) then
    return jsonb_build_object('status', 'mismatch', 'new', false);
  end if;
  if p_success and p_amount_cents = round(o.total * 100) then
    update najm_pay_orders set status = 'paid', txn_id = p_txn, method = left(p_method, 40), paid_at = now() where id = o.id;
    perform najm_store_take(o.id);
    insert into najm_events(project_id, owner, type, data, total)
    values (o.project_id, o.owner, 'order', jsonb_build_object('paid', true, 'ref', o.ref, 'method', left(p_method, 40), 'verified', o.verified,
      'items', o.items, 'name', o.customer->>'name', 'phone', o.customer->>'phone', 'email', o.customer->>'email', 'address', o.customer->>'address', 'notes', o.customer->>'notes',
      'zone', o.zone, 'coupon', o.coupon, 'discount', o.discount, 'shipping', o.shipping, 'tax', o.tax), o.total);
    return jsonb_build_object('status', 'paid', 'new', true);
  end if;
  if not p_success then update najm_pay_orders set status = 'failed', txn_id = p_txn where id = o.id and status = 'pending'; end if;
  return jsonb_build_object('status', case when p_success then 'mismatch' else 'failed' end, 'new', false);
end $$;

create or replace function public.najm_pay_status(p_ref text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', o.status, 'total', o.total, 'currency', o.currency, 'items', o.items,
    'name', o.customer->>'name', 'created_at', o.created_at, 'paid_at', o.paid_at, 'site', p.name, 'slug', p.slug,
    'subtotal', o.subtotal, 'discount', o.discount, 'shipping', o.shipping, 'tax', o.tax, 'coupon', o.coupon, 'zone', o.zone,
    'fulfillment', o.fulfillment, 'tracking', o.tracking, 'carrier', o.carrier, 'method', o.method)
  from najm_pay_orders o join najm_projects p on p.id = o.project_id where o.ref = p_ref
$$;

-- Owner or editor: move an order along (preparing, shipped with a tracking number, delivered, cancelled).
create or replace function public.najm_order_fulfill(p_ref text, p_status text, p_tracking text, p_carrier text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders; it jsonb;
begin
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null or auth.uid() is null or not (najm_owns(o.project_id) or najm_member_edits(o.project_id)) then raise exception 'forbidden'; end if;
  if p_status not in ('new', 'preparing', 'shipped', 'delivered', 'cancelled') then raise exception 'bad status'; end if;
  -- a cancelled order gives its stock back once
  if p_status = 'cancelled' and o.fulfillment <> 'cancelled' and o.stock_taken then
    for it in select * from jsonb_array_elements(o.items) loop
      update najm_stock set qty = qty + greatest(coalesce((it->>'qty')::int, 1), 1), updated_at = now() where project_id = o.project_id and key = it->>'key' and track;
    end loop;
    update najm_pay_orders set stock_taken = false where id = o.id;
  end if;
  update najm_pay_orders set fulfillment = p_status, tracking = nullif(left(coalesce(p_tracking, ''), 80), ''), carrier = nullif(left(coalesce(p_carrier, ''), 40), '') where id = o.id;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.najm_order_fulfill(text, text, text, text) from public, anon;
grant execute on function public.najm_order_fulfill(text, text, text, text) to authenticated;

-- Owner or editor: sales over the last N days (paid and cash-on-delivery orders that are not cancelled).
create or replace function public.najm_store_report(p_project uuid, p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(coalesce(p_days, 30), 1), 365); r jsonb;
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_member_edits(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  with o as (select * from najm_pay_orders where project_id = p_project and status in ('paid', 'cod') and fulfillment <> 'cancelled' and created_at > now() - make_interval(days => d))
  select jsonb_build_object(
    'orders', (select count(*) from o), 'revenue', (select coalesce(sum(total), 0) from o), 'discounts', (select coalesce(sum(discount), 0) from o),
    'shipping', (select coalesce(sum(shipping), 0) from o), 'tax', (select coalesce(sum(tax), 0) from o),
    'cod', (select count(*) from o where status = 'cod'), 'card', (select count(*) from o where status = 'paid'),
    'by_day', coalesce((select jsonb_agg(x order by x->>'day') from (select jsonb_build_object('day', to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), 'orders', count(*), 'revenue', sum(total)) x
      from o group by to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD')) q), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(x) from (select jsonb_build_object('name', i->>'name', 'qty', sum(coalesce((i->>'qty')::int, 1)), 'revenue', sum(coalesce((i->>'price')::numeric, 0) * coalesce((i->>'qty')::int, 1))) x
      from o, jsonb_array_elements(o.items) i group by i->>'name' order by sum(coalesce((i->>'qty')::int, 1)) desc limit 10) q), '[]'::jsonb),
    'coupons', coalesce((select jsonb_agg(x) from (select jsonb_build_object('code', coupon, 'uses', count(*), 'discount', sum(discount)) x from o where coupon is not null group by coupon) q), '[]'::jsonb),
    'low', coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'qty', s.qty) order by s.qty) from najm_stock s where s.project_id = p_project and s.track
      and s.qty <= coalesce((select low_stock from najm_store where project_id = p_project), 3)), '[]'::jsonb),
    'open', (select count(*) from najm_pay_orders where project_id = p_project and status in ('paid', 'cod') and fulfillment in ('new', 'preparing'))
  ) into r;
  return r;
end $$;
revoke execute on function public.najm_store_report(uuid, int) from public, anon;
grant execute on function public.najm_store_report(uuid, int) to authenticated;
