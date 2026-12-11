-- v44 (11 Dec 2026): store gaps. Product options (size, colour) with their own stock, store currency, carrier
-- tracking links, digital products delivered after payment, return requests with refunds and restock, a printable
-- invoice (no schema), abandoned-cart reminders only for customers who asked for one, and card payments through the
-- owner's own Stripe account next to Paymob. Needs v43 (najm_connections).

alter table public.najm_store add column if not exists currency text not null default 'EGP';
alter table public.najm_store drop constraint if exists najm_store_currency_check;
alter table public.najm_store add constraint najm_store_currency_check check (currency in ('EGP', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'QAR', 'MAD', 'TRY', 'CAD', 'AUD'));
alter table public.najm_store add column if not exists carriers jsonb not null default '[]'::jsonb;
alter table public.najm_store add column if not exists returns_days int not null default 14;
alter table public.najm_store drop constraint if exists najm_store_returns_days_check;
alter table public.najm_store add constraint najm_store_returns_days_check check (returns_days between 0 and 90);
alter table public.najm_store add column if not exists cart_reminder boolean not null default false;

alter table public.najm_pay_orders add column if not exists remind_ok boolean not null default false;
alter table public.najm_pay_orders add column if not exists reminded_at timestamptz;
alter table public.najm_pay_orders add column if not exists stripe_session text;
alter table public.najm_pay_orders add column if not exists delivered_at timestamptz;
create index if not exists najm_pay_orders_pending on public.najm_pay_orders(created_at) where status = 'pending';

-- Digital products: a link the customer gets on the order page once the order is paid.
create table if not exists public.najm_digital (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  key text not null,
  name text not null,
  url text not null check (url ~ '^https://[^\s<>"]{4,}$' and length(url) <= 608),
  note text check (note is null or length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (project_id, key)
);
alter table public.najm_digital enable row level security;
drop policy if exists najm_digital_rw on public.najm_digital;
create policy najm_digital_rw on public.najm_digital for all using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));

-- Return requests: the customer asks from the order page; the owner approves, rejects or records the refund.
create table if not exists public.najm_returns (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  ref text not null,
  items jsonb not null default '[]'::jsonb,
  reason text not null check (length(reason) between 3 and 600),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'refunded')),
  amount numeric check (amount is null or amount >= 0),
  restocked boolean not null default false,
  note text check (note is null or length(note) <= 400),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists najm_returns_project on public.najm_returns(project_id, created_at desc);
create unique index if not exists najm_returns_open on public.najm_returns(ref) where status in ('requested', 'approved');
alter table public.najm_returns enable row level security;
drop policy if exists najm_returns_read on public.najm_returns;
create policy najm_returns_read on public.najm_returns for select using (najm_owns(project_id) or najm_member_edits(project_id));

-- Is the owner's Stripe connected and allowed (paid plan, like Paymob)?
create or replace function public.najm_stripe_on(p_project uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (select 1 from najm_connections c join najm_projects p on p.id = c.project_id join najm_profiles f on f.id = p.owner
    where c.project_id = p_project and c.kind = 'stripe' and (f.is_admin or najm_effective_plan(f.plan, f.plan_expires_at) <> 'free'));
end $$;
revoke execute on function public.najm_stripe_on(uuid) from public, anon, authenticated;

-- Public: what a published site's checkout shows (currency, which ways to pay).
create or replace function public.najm_store_public(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p najm_projects; cur text;
begin
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return null; end if;
  select coalesce((select currency from najm_store where project_id = p.id), 'EGP') into cur;
  return jsonb_build_object('currency', cur, 'paymob', cur = 'EGP' and najm_pay_enabled(p_slug), 'stripe', najm_stripe_on(p.id),
    'remind', coalesce((select cart_reminder from najm_store where project_id = p.id), false));
end $$;
grant execute on function public.najm_store_public(text) to anon, authenticated;

-- Server: what a checkout needs (adds currency, Stripe and reminders to v35).
create or replace function public.najm_store_site(p_secret text, p_slug text, p_coupon text, p_keys text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p najm_projects; s najm_store; c najm_site_coupons; cur text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return null; end if;
  select * into s from najm_store where project_id = p.id;
  cur := coalesce(s.currency, 'EGP');
  if coalesce(p_coupon, '') <> '' then select * into c from najm_site_coupons where project_id = p.id and code = upper(trim(p_coupon)); end if;
  return jsonb_build_object('project_id', p.id, 'html', p.html, 'name', p.name, 'currency', cur,
    'store', case when s.project_id is null then null else jsonb_build_object('cod', s.cod, 'tax_rate', s.tax_rate, 'tax_included', s.tax_included, 'min_order', s.min_order, 'zones', s.zones, 'remind', s.cart_reminder) end,
    'pay', cur = 'EGP' and najm_pay_enabled(p_slug),
    'stripe', najm_stripe_on(p.id),
    'coupon', case when c.id is null then null else jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'min_total', c.min_total, 'max_uses', c.max_uses, 'used', c.used,
      'once_per_phone', c.once_per_phone, 'starts_at', c.starts_at, 'ends_at', c.ends_at, 'enabled', c.enabled) end,
    'stock', coalesce((select jsonb_object_agg(key, qty) from najm_stock where project_id = p.id and track and key = any(coalesce(p_keys, '{}'))), '{}'::jsonb));
end $$;

-- Server: place an order (v35 plus Stripe, the store currency and the customer's own yes to one cart reminder).
create or replace function public.najm_store_place(p_secret text, p_slug text, p_ref text, p_items jsonb, p_amounts jsonb, p_customer jsonb, p_coupon text, p_zone text, p_method text, p_verified boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p najm_projects; n int; it jsonb; bad text[] := '{}'; have int; c najm_site_coupons; oid bigint; tot numeric := (p_amounts->>'total')::numeric;
  cur text; remind boolean := coalesce(p_customer->>'remind', '') = 'true'; cust jsonb := p_customer - 'remind';
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_method not in ('card', 'cod', 'stripe') then raise exception 'bad method'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then raise exception 'not found'; end if;
  if p_method = 'cod' and not najm_store_cod(p_slug) then return jsonb_build_object('error', 'cod_off'); end if;
  if p_method = 'stripe' and not najm_stripe_on(p.id) then return jsonb_build_object('error', 'stripe_off'); end if;
  cur := coalesce((select currency from najm_store where project_id = p.id), 'EGP');
  if p_method = 'card' and cur <> 'EGP' then return jsonb_build_object('error', 'currency'); end if;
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
      or (c.once_per_phone and exists (select 1 from najm_site_coupon_uses u where u.coupon_id = c.id and u.phone = cust->>'phone')) then
      return jsonb_build_object('error', 'coupon');
    end if;
  end if;
  insert into najm_pay_orders(ref, project_id, owner, items, total, currency, customer, verified, status, method, subtotal, discount, shipping, tax, coupon, zone, remind_ok)
  values (p_ref, p.id, p.owner, p_items, tot, cur, cust, coalesce(p_verified, false), case when p_method = 'cod' then 'cod' else 'pending' end, case when p_method in ('cod', 'stripe') then p_method end,
    (p_amounts->>'subtotal')::numeric, coalesce((p_amounts->>'discount')::numeric, 0), coalesce((p_amounts->>'shipping')::numeric, 0), coalesce((p_amounts->>'tax')::numeric, 0), nullif(p_coupon, ''), nullif(left(coalesce(p_zone, ''), 60), ''),
    remind and p_method <> 'cod' and coalesce(cust->>'email', '') <> '')
  returning id into oid;
  if p_method = 'cod' then
    perform najm_store_take(oid);
    insert into najm_events(project_id, owner, type, data, total)
    values (p.id, p.owner, 'order', jsonb_build_object('paid', false, 'cod', true, 'ref', p_ref, 'method', 'cod', 'verified', coalesce(p_verified, false), 'items', p_items,
      'name', cust->>'name', 'phone', cust->>'phone', 'email', cust->>'email', 'address', cust->>'address', 'notes', cust->>'notes',
      'zone', p_zone, 'coupon', nullif(p_coupon, ''), 'discount', p_amounts->'discount', 'shipping', p_amounts->'shipping', 'tax', p_amounts->'tax', 'currency', cur), tot);
  end if;
  return jsonb_build_object('ok', true, 'currency', cur);
end $$;
revoke execute on function public.najm_store_place(text, text, text, jsonb, jsonb, jsonb, text, text, text, boolean) from public;
grant execute on function public.najm_store_place(text, text, text, jsonb, jsonb, jsonb, text, text, text, boolean) to anon, authenticated;

-- Server: Stripe. Keep the Checkout Session id, list what is still waiting, and mark a session paid after the server
-- read it back from Stripe with the owner's key (amount, currency and our order reference must all match).
create or replace function public.najm_stripe_set(p_secret text, p_ref text, p_session text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_session !~ '^cs_(live|test)_[A-Za-z0-9]{10,200}$' then raise exception 'bad session'; end if;
  update najm_pay_orders set stripe_session = p_session where ref = p_ref and method = 'stripe' and status = 'pending' and stripe_session is null;
end $$;
revoke execute on function public.najm_stripe_set(text, text, text) from public;
grant execute on function public.najm_stripe_set(text, text, text) to anon, authenticated;

create or replace function public.najm_stripe_pending(p_secret text, p_ref text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('ref', o.ref, 'project_id', o.project_id, 'session', o.stripe_session) order by o.id)
    from (select * from najm_pay_orders x where x.method = 'stripe' and x.status = 'pending' and x.stripe_session is not null
      and (case when p_ref is null then x.created_at > now() - interval '3 days' else x.ref = p_ref end) order by x.id limit 200) o), '[]'::jsonb);
end $$;
revoke execute on function public.najm_stripe_pending(text, text) from public;
grant execute on function public.najm_stripe_pending(text, text) to anon, authenticated;

create or replace function public.najm_stripe_mark(p_secret text, p_ref text, p_session text, p_paid boolean, p_amount_minor bigint, p_currency text, p_expired boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null or o.method <> 'stripe' then return jsonb_build_object('error', 'none'); end if;
  if o.status = 'paid' then return jsonb_build_object('status', 'paid', 'new', false); end if;
  if o.stripe_session is distinct from p_session then return jsonb_build_object('status', 'mismatch', 'new', false); end if;
  if p_paid and p_amount_minor = round(o.total * 100) and upper(coalesce(p_currency, '')) = o.currency then
    update najm_pay_orders set status = 'paid', txn_id = p_session, paid_at = now() where id = o.id;
    perform najm_store_take(o.id);
    insert into najm_events(project_id, owner, type, data, total)
    values (o.project_id, o.owner, 'order', jsonb_build_object('paid', true, 'ref', o.ref, 'method', 'stripe', 'verified', o.verified,
      'items', o.items, 'name', o.customer->>'name', 'phone', o.customer->>'phone', 'email', o.customer->>'email', 'address', o.customer->>'address', 'notes', o.customer->>'notes',
      'zone', o.zone, 'coupon', o.coupon, 'discount', o.discount, 'shipping', o.shipping, 'tax', o.tax, 'currency', o.currency), o.total);
    return jsonb_build_object('status', 'paid', 'new', true);
  end if;
  if p_expired then update najm_pay_orders set status = 'failed' where id = o.id and status = 'pending'; return jsonb_build_object('status', 'failed', 'new', false); end if;
  return jsonb_build_object('status', case when p_paid then 'mismatch' else 'pending' end, 'new', false);
end $$;
revoke execute on function public.najm_stripe_mark(text, text, text, boolean, bigint, text, boolean) from public;
grant execute on function public.najm_stripe_mark(text, text, text, boolean, bigint, text, boolean) to anon, authenticated;

-- Owner or editor: delivery status (v35 plus the delivery date, which starts the return window).
create or replace function public.najm_order_fulfill(p_ref text, p_status text, p_tracking text, p_carrier text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders; it jsonb;
begin
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null or auth.uid() is null or not (najm_owns(o.project_id) or najm_member_edits(o.project_id)) then raise exception 'forbidden'; end if;
  if p_status not in ('new', 'preparing', 'shipped', 'delivered', 'cancelled') then raise exception 'bad status'; end if;
  if p_status = 'cancelled' and o.fulfillment <> 'cancelled' and o.stock_taken then
    for it in select * from jsonb_array_elements(o.items) loop
      update najm_stock set qty = qty + greatest(coalesce((it->>'qty')::int, 1), 1), updated_at = now() where project_id = o.project_id and key = it->>'key' and track;
    end loop;
    update najm_pay_orders set stock_taken = false where id = o.id;
  end if;
  update najm_pay_orders set fulfillment = p_status, tracking = nullif(left(coalesce(p_tracking, ''), 80), ''), carrier = nullif(left(coalesce(p_carrier, ''), 40), ''),
    delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end where id = o.id;
  return jsonb_build_object('ok', true);
end $$;

-- Public by order reference (a long random code only the customer has): the receipt, with the carrier's tracking
-- link, digital downloads once paid, and where a return stands.
create or replace function public.najm_pay_status(p_ref text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o najm_pay_orders; p najm_projects; s najm_store; turl text; r najm_returns; dl jsonb; v_until timestamptz;
begin
  select * into o from najm_pay_orders where ref = p_ref;
  if o.id is null then return null; end if;
  select * into p from najm_projects where id = o.project_id;
  select * into s from najm_store where project_id = o.project_id;
  if o.tracking is not null and o.carrier is not null then
    select replace(c->>'url', '{n}', o.tracking) into turl from jsonb_array_elements(coalesce(s.carriers, '[]'::jsonb)) c
      where lower(c->>'name') = lower(o.carrier) and c->>'url' ~ '^https://[^\s<>"]+\{n\}' limit 1;
    if turl is not null and o.tracking !~ '^[A-Za-z0-9._-]{3,60}$' then turl := null; end if;
  end if;
  if o.status = 'paid' then
    select jsonb_agg(jsonb_build_object('name', d.name, 'url', d.url, 'note', d.note)) into dl from najm_digital d
      where d.project_id = o.project_id and d.key in (select coalesce(i->>'base', i->>'key') from jsonb_array_elements(o.items) i union select i->>'key' from jsonb_array_elements(o.items) i);
  end if;
  select * into r from najm_returns where ref = o.ref order by id desc limit 1;
  if o.status in ('paid', 'cod') and o.fulfillment = 'delivered' and coalesce(s.returns_days, 14) > 0 then
    v_until := coalesce(o.delivered_at, o.created_at) + make_interval(days => coalesce(s.returns_days, 14));
  end if;
  return jsonb_build_object('status', o.status, 'total', o.total, 'currency', o.currency, 'items', o.items,
    'name', o.customer->>'name', 'created_at', o.created_at, 'paid_at', o.paid_at, 'site', p.name, 'slug', p.slug,
    'subtotal', o.subtotal, 'discount', o.discount, 'shipping', o.shipping, 'tax', o.tax, 'coupon', o.coupon, 'zone', o.zone,
    'fulfillment', o.fulfillment, 'tracking', o.tracking, 'carrier', o.carrier, 'method', o.method, 'tracking_url', turl,
    'downloads', coalesce(dl, '[]'::jsonb), 'returns_until', v_until,
    'return', case when r.id is null then null else jsonb_build_object('status', r.status, 'amount', r.amount, 'note', r.note, 'at', r.created_at) end,
    'tax_rate', s.tax_rate, 'tax_included', s.tax_included, 'address', o.customer->>'address', 'phone_tail', right(regexp_replace(coalesce(o.customer->>'phone', ''), '\D', '', 'g'), 3));
end $$;
grant execute on function public.najm_pay_status(text) to anon, authenticated;

-- Customer: ask for a return. The order reference and the phone on the order must both match, within the window.
create or replace function public.najm_return_request(p_ref text, p_phone text, p_items jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders; s najm_store; d text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9); rid bigint; picked jsonb := '[]'::jsonb; it jsonb; want jsonb;
begin
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null or length(d) < 9 or right(regexp_replace(coalesce(o.customer->>'phone', ''), '\D', '', 'g'), 9) <> d then return jsonb_build_object('error', 'match'); end if;
  if o.status not in ('paid', 'cod') or o.fulfillment <> 'delivered' then return jsonb_build_object('error', 'state'); end if;
  select * into s from najm_store where project_id = o.project_id;
  if coalesce(s.returns_days, 14) = 0 or now() > coalesce(o.delivered_at, o.created_at) + make_interval(days => coalesce(s.returns_days, 14)) then return jsonb_build_object('error', 'window'); end if;
  if exists (select 1 from najm_returns where ref = o.ref and status in ('requested', 'approved', 'refunded')) then return jsonb_build_object('error', 'exists'); end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then return jsonb_build_object('error', 'reason'); end if;
  -- only lines that are on the order, never more than was bought
  for it in select * from jsonb_array_elements(o.items) loop
    select w into want from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) w where w->>'key' = it->>'key' limit 1;
    if want is not null and coalesce((want->>'qty')::int, 0) > 0 then
      picked := picked || jsonb_build_object('key', it->>'key', 'name', it->>'name', 'price', it->'price', 'qty', least((want->>'qty')::int, greatest(coalesce((it->>'qty')::int, 1), 1)));
    end if;
    want := null;
  end loop;
  if jsonb_array_length(picked) = 0 then return jsonb_build_object('error', 'items'); end if;
  insert into najm_returns(project_id, ref, items, reason) values (o.project_id, o.ref, picked, left(trim(p_reason), 600)) returning id into rid;
  perform najm_notify(o.owner, 'order', left('طلب إرجاع #' || upper(substr(o.ref, 3, 8)), 120), left(trim(p_reason), 200), '/p/' || o.project_id::text || '?tab=store');
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.najm_return_request(text, text, jsonb, text) to anon, authenticated;

-- Owner or editor: decide a return. Refunds are made in Paymob or Stripe and recorded here; restock happens once.
create or replace function public.najm_return_decide(p_id bigint, p_status text, p_amount numeric, p_restock boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r najm_returns; o najm_pay_orders; it jsonb;
begin
  select * into r from najm_returns where id = p_id for update;
  if r.id is null or auth.uid() is null or not (najm_owns(r.project_id) or najm_member_edits(r.project_id)) then raise exception 'forbidden'; end if;
  if p_status not in ('approved', 'rejected', 'refunded') then raise exception 'bad status'; end if;
  if r.status in ('rejected', 'refunded') then return jsonb_build_object('error', 'closed'); end if;
  select * into o from najm_pay_orders where ref = r.ref;
  if p_amount is not null and (p_amount < 0 or p_amount > o.total) then return jsonb_build_object('error', 'amount'); end if;
  if coalesce(p_restock, false) and not r.restocked and p_status in ('approved', 'refunded') then
    for it in select * from jsonb_array_elements(r.items) loop
      update najm_stock set qty = qty + greatest(coalesce((it->>'qty')::int, 1), 1), updated_at = now() where project_id = r.project_id and key = it->>'key' and track;
    end loop;
    r.restocked := true;
  end if;
  update najm_returns set status = p_status, amount = case when p_status = 'refunded' then coalesce(p_amount, amount) else amount end, restocked = r.restocked,
    note = nullif(left(coalesce(p_note, ''), 400), ''), decided_at = now() where id = r.id;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.najm_return_decide(bigint, text, numeric, boolean, text) from public, anon;
grant execute on function public.najm_return_decide(bigint, text, numeric, boolean, text) to authenticated;

-- Server (nightly): carts left at the payment page by customers who ticked "remind me". One reminder per order,
-- 2 to 48 hours old, skipped when the same phone ordered again since. Marks them so they are never sent twice.
create or replace function public.najm_cart_reminders(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  with due as (
    select o.id from najm_pay_orders o join najm_store s on s.project_id = o.project_id join najm_projects p on p.id = o.project_id
    where o.status in ('pending', 'failed') and o.remind_ok and o.reminded_at is null and s.cart_reminder and p.published and p.archived_at is null
      and o.created_at between now() - interval '48 hours' and now() - interval '2 hours'
      and coalesce(o.customer->>'email', '') ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
      and not exists (select 1 from najm_pay_orders x where x.project_id = o.project_id and x.id > o.id and x.customer->>'phone' = o.customer->>'phone' and x.status in ('paid', 'cod', 'pending'))
    order by o.id limit 100 for update of o skip locked
  ), marked as (
    update najm_pay_orders o set reminded_at = now() from due where o.id = due.id returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('ref', m.ref, 'email', m.customer->>'email', 'name', m.customer->>'name', 'items', m.items, 'total', m.total, 'currency', m.currency,
    'site', p.name, 'slug', p.slug)), '[]'::jsonb) into out from marked m join najm_projects p on p.id = m.project_id;
  return out;
end $$;
revoke execute on function public.najm_cart_reminders(text) from public;
grant execute on function public.najm_cart_reminders(text) to anon, authenticated;
