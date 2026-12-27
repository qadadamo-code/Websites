-- v111: Najm's own plans paid in EGP through Paymob (card and wallet), with monthly auto-renewal through
-- Paymob subscriptions. Paddle and manual transfers stay as they are.
--
-- Flow:
--   1. The signed-in customer calls najm_paymob_start(items, coupon): one pending najm_payments row per item,
--      priced on the server from najm_price_doc() (the payment guard checks the price again).
--   2. The server creates a Paymob intention for the total and stores Paymob's order id on the rows
--      (najm_paymob_attach, server secret).
--   3. Paymob's signed transaction callback calls najm_paymob_apply(order, txn, amount, success): when the
--      amount matches, the rows are approved and granted by najm_payment_grant (the same grant an admin
--      approval gives).
--   4. A monthly plan bought alone is a Paymob subscription; its signed webhooks call najm_paymob_sub_event,
--      which links the subscription to the customer and grants each later monthly charge.
-- Paymob rows are never approved by hand: najm_review_payment refuses them.

alter table public.najm_payments add column if not exists provider_order text;
alter table public.najm_payments add column if not exists provider_txn text;
create index if not exists najm_payments_provider_order on public.najm_payments(provider_order) where provider_order is not null;
create index if not exists najm_payments_provider_txn on public.najm_payments(provider_txn) where provider_txn is not null;

create table if not exists public.najm_paymob_events (
  event_id text primary key, kind text not null, created_at timestamptz not null default now()
);
alter table public.najm_paymob_events enable row level security;

create table if not exists public.najm_paymob_subs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sub_id text not null unique,
  plan text not null,
  state text,
  next_billing date,
  updated_at timestamptz not null default now()
);
alter table public.najm_paymob_subs enable row level security;
drop policy if exists najm_paymob_subs_sel on public.najm_paymob_subs;
create policy najm_paymob_subs_sel on public.najm_paymob_subs for select using (user_id = auth.uid() or najm_is_admin());

-- The price of one item as the payment guard computes it (EGP, whole pounds). Null when the item is unknown.
create or replace function public.najm_price_expected(p_plan text, p_months int, p_stars int, p_coupon text)
returns int language plpgsql stable security definer set search_path = public as $$
declare doc jsonb := najm_price_doc(); base int; expected numeric; m int := coalesce(p_months, 1); pct int;
begin
  if p_plan in ('start', 'pro', 'business') then
    if m not in (1, 12) then return null; end if;
    base := (doc #>> array['plans', p_plan, 'price'])::int;
    expected := base * case when m = 12 then 10 else 1 end;
  elsif p_plan = 'wa' then
    if m <> 1 then return null; end if;
    base := (doc #>> '{wa,price}')::int; expected := base;
  elsif p_plan = 'pack' then
    if m <> 1 then return null; end if;
    select (e.value ->> 'price')::int into base from jsonb_each(doc -> 'packs') e where (e.value ->> 'stars')::int = p_stars limit 1;
    expected := base;
  else
    return null;
  end if;
  if base is null then return null; end if;
  if p_coupon is not null then
    select least(c.percent, 90) into pct from najm_coupons c
    where c.code = p_coupon and c.active and c.percent > 0 and (c.expires_at is null or c.expires_at > now());
    if pct is not null then expected := round(expected * (100 - pct) / 100.0); end if;
  end if;
  return expected::int;
end $$;

-- What an approved payment gives the customer. Called by najm_review_payment (admin approval) and by the
-- Paymob functions below, never directly by a client.
create or replace function public.najm_payment_grant(p_id uuid, p_credits int default 0)
returns void language plpgsql security definer set search_path = public as $$
declare pay najm_payments; m int; added int;
begin
  select * into pay from najm_payments where id = p_id;
  if not found or pay.status <> 'approved' then raise exception 'not approved'; end if;
  m := case when coalesce(pay.months, 1) = 12 then 12 else 1 end;
  if pay.coupon is not null and not exists(select 1 from najm_coupon_uses where code = pay.coupon and user_id = pay.user_id)
     and exists(select 1 from najm_coupons where code = pay.coupon) then
    insert into najm_coupon_uses(code, user_id) values (pay.coupon, pay.user_id);
    update najm_coupons set used = used + 1 where code = pay.coupon;
  end if;
  if pay.plan = 'domain' then
    if coalesce(pay.domain, '') = '' then raise exception 'no domain on payment'; end if;
    insert into najm_domains(domain, user_id, project_id, payment_id, price_egp, status)
    values (lower(pay.domain), pay.user_id, pay.project_id, pay.id, pay.amount_egp, 'paid')
    on conflict (domain) do update set payment_id = excluded.payment_id, price_egp = excluded.price_egp,
      expires_at = case when najm_domains.status = 'active' then coalesce(najm_domains.expires_at, now()) + interval '1 year' else najm_domains.expires_at end;
    perform najm_notify(pay.user_id, 'payment', 'استلمنا دفعة النطاق', 'تأكد الدفع. يُسجَّل النطاق ' || lower(pay.domain) || ' ويُربط بموقعك خلال 24 ساعة.', '/account?tab=payments');
    return;
  elsif pay.plan = 'pack' then
    added := case when exists (select 1 from jsonb_each(najm_price_doc() -> 'packs') e where (e.value ->> 'stars')::int = pay.stars) then pay.stars else 0 end;
    update najm_profiles set credits = credits + added where id = pay.user_id;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, added, 'payment pack');
    perform najm_notify(pay.user_id, 'payment', 'أُضيفت النجوم إلى رصيدك', 'أُضيفت ' || added || ' نجمة إلى رصيدك.', '/account?tab=usage');
    return;
  elsif pay.plan = 'wa' then
    insert into najm_wa(user_id, addon_until, msgs_left, designs_left) values (pay.user_id, now() + interval '30 days', 600, 25)
    on conflict (user_id) do update set addon_until = greatest(coalesce(najm_wa.addon_until, now()), now()) + interval '30 days',
      msgs_left = najm_wa.msgs_left + 600, designs_left = najm_wa.designs_left + 25;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, 0, 'payment wa addon');
  else
    added := coalesce((najm_price_doc() #>> array['plans', pay.plan, 'credits'])::int, greatest(least(coalesce(p_credits, 0), 50000), 0)) * m;
    update najm_profiles set credits = credits + added, plan = pay.plan,
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => 30 * m)
    where id = pay.user_id;
    update najm_projects set archived_at = null where owner = pay.user_id;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, added, 'payment '||pay.plan);
  end if;
  perform najm_notify(pay.user_id, 'payment', 'تم تفعيل باقتك', 'فُعّلت باقتك وأُضيفت النجوم إلى رصيدك.', '/account?tab=plan');
end $$;
revoke all on function public.najm_payment_grant(uuid, int) from public, anon, authenticated;

-- Admin approval of a transfer: unchanged behaviour, the grant now lives in najm_payment_grant.
-- p_credits is kept for the existing callers; plan stars come from the price document as before.
create or replace function public.najm_review_payment(p_id uuid, p_approve boolean, p_credits integer)
returns void language plpgsql security definer set search_path = public as $$
declare pay najm_payments;
begin
  if not najm_admin_can(array['finance']) then raise exception 'forbidden'; end if;
  select * into pay from najm_payments where id = p_id for update;
  if pay.status <> 'pending' then raise exception 'already reviewed'; end if;
  if pay.method = 'paymob' then raise exception 'PAYMOB_AUTO'; end if;
  if pay.user_id = auth.uid() and najm_admin_role() <> 'owner' then raise exception 'SELF_REVIEW'; end if;
  update najm_payments set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now() where id = p_id;
  if not p_approve then
    perform najm_notify(pay.user_id, 'payment', 'تعذّر تأكيد التحويل', 'راجعنا الإيصال ولم نجد التحويل. تواصل معنا عبر الدعم الفني لحل المشكلة.', '/account?tab=payments');
    return;
  end if;
  perform najm_payment_grant(p_id, p_credits);
end $$;

-- Customers cannot write Paymob rows themselves; only najm_paymob_start (below) can.
create or replace function public.najm_payment_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare doc jsonb := najm_price_doc(); base int; expected numeric; m int := coalesce(new.months, 1); pct int;
begin
  if auth.uid() is null then return new; end if;
  if new.method = 'paddle' then raise exception 'METHOD'; end if;
  if new.method = 'paymob' and coalesce(current_setting('najm.paymob_ok', true), '') <> '1' then raise exception 'METHOD'; end if;
  if najm_admin_role() = 'owner' then return new; end if;
  if new.plan in ('start', 'pro', 'business') then
    base := (doc #>> array['plans', new.plan, 'price'])::int;
    if m not in (1, 12) then raise exception 'PRICE_CHANGED'; end if;
    expected := base * case when m = 12 then 10 else 1 end;
  elsif new.plan = 'wa' then
    base := (doc #>> '{wa,price}')::int;
    if m <> 1 then raise exception 'PRICE_CHANGED'; end if;
    expected := base;
  elsif new.plan = 'pack' then
    select (e.value ->> 'price')::int into base from jsonb_each(doc -> 'packs') e where (e.value ->> 'stars')::int = new.stars limit 1;
    if base is null or m <> 1 then raise exception 'PRICE_CHANGED'; end if;
    expected := base;
  elsif new.plan = 'domain' then
    if m <> 1 then raise exception 'PRICE_CHANGED'; end if;
    return new;
  else
    raise exception 'PLAN';
  end if;
  if base is null then raise exception 'PRICE_CHANGED'; end if;
  if new.coupon is not null then
    select least(c.percent, 90) into pct from najm_coupons c
    where c.code = new.coupon and c.active and c.percent > 0 and (c.expires_at is null or c.expires_at > now());
    if pct is not null then expected := round(expected * (100 - pct) / 100.0); end if;
  end if;
  if new.amount_egp is null or abs(new.amount_egp - expected) > 1 then
    raise exception 'PRICE_CHANGED' using hint = 'expected ' || expected::text;
  end if;
  return new;
end $$;

-- 1. Start a Paymob checkout. Items: a main plan, the WhatsApp add-on, a main plan with the add-on, or one
-- star pack. Returns the new row ids and the total in EGP.
create or replace function public.najm_paymob_start(p_items jsonb, p_coupon text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); it jsonb; ids uuid[] := '{}'; total int := 0; amt int; pl text; m int; st int; cp text; rid uuid;
  plans text[] := '{}';
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 2 then raise exception 'ITEMS'; end if;
  select array_agg(e ->> 'plan') into plans from jsonb_array_elements(p_items) e;
  if not (plans <@ array['start','pro','business','wa','pack']) then raise exception 'PLAN'; end if;
  if array_length(plans, 1) = 2 and not ('wa' = any(plans) and (plans[1] in ('start','pro','business') or plans[2] in ('start','pro','business')) and plans[1] <> plans[2]) then raise exception 'ITEMS'; end if;
  cp := nullif(upper(trim(coalesce(p_coupon, ''))), '');
  if cp is not null then perform najm_coupon_check(cp); end if;
  -- an earlier checkout this customer left unpaid is closed, so it never reads as waiting for review
  update najm_payments set status = 'rejected', reviewed_at = now()
  where user_id = uid and method = 'paymob' and status = 'pending' and created_at < now() - interval '2 hours';
  perform set_config('najm.paymob_ok', '1', true);
  for it in select * from jsonb_array_elements(p_items) loop
    pl := it ->> 'plan';
    m := case when pl in ('start','pro','business') then coalesce(nullif(it ->> 'months', '')::int, 1) else 1 end;
    st := case when pl = 'pack' then nullif(it ->> 'stars', '')::int end;
    amt := najm_price_expected(pl, m, st, cp);
    if amt is null or amt <= 0 then raise exception 'PRICE_CHANGED'; end if;
    insert into najm_payments(user_id, plan, amount_egp, method, status, months, stars, coupon)
    values (uid, pl, amt, 'paymob', 'pending', m, st, cp) returning id into rid;
    ids := ids || rid; total := total + amt;
  end loop;
  perform set_config('najm.paymob_ok', '', true);
  return jsonb_build_object('ids', to_jsonb(ids), 'total', total);
end $$;
revoke all on function public.najm_paymob_start(jsonb, text) from public, anon;
grant execute on function public.najm_paymob_start(jsonb, text) to authenticated;

-- 2. Store Paymob's order id on the rows of a checkout (server only).
create or replace function public.najm_paymob_attach(p_secret text, p_ids uuid[], p_order text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  if coalesce(p_order, '') = '' then raise exception 'order'; end if;
  update najm_payments set provider_order = p_order
  where id = any(p_ids) and method = 'paymob' and status = 'pending' and provider_order is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- 3. A signed transaction result from Paymob. Grants the checkout once, only when the paid amount matches.
create or replace function public.najm_paymob_apply(p_secret text, p_order text, p_txn text, p_amount_cents bigint, p_success boolean)
returns text language plpgsql security definer set search_path = public as $$
declare s bigint; n int; r record;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  if coalesce(p_order, '') = '' then return 'none'; end if;
  perform 1 from najm_payments where provider_order = p_order and method = 'paymob' for update;
  select coalesce(sum(amount_egp), 0), count(*) into s, n from najm_payments
  where provider_order = p_order and method = 'paymob' and status = 'pending';
  if n = 0 then
    return case when exists(select 1 from najm_payments where provider_order = p_order and method = 'paymob' and status = 'approved') then 'duplicate' else 'none' end;
  end if;
  if not coalesce(p_success, false) then return 'failed'; end if;
  if s * 100 <> p_amount_cents then return 'mismatch'; end if;
  for r in select id from najm_payments where provider_order = p_order and method = 'paymob' and status = 'pending' order by (plan = 'wa') loop
    update najm_payments set status = 'approved', reviewed_at = now(), provider_txn = p_txn, reference = 'Paymob ' || p_txn where id = r.id;
    perform najm_payment_grant(r.id);
  end loop;
  return 'applied';
end $$;

-- 4. A signed subscription webhook from Paymob (created, Successful Transaction, canceled, suspended, ...).
-- The first charge is granted by najm_paymob_apply; this grants only the later monthly charges.
create or replace function public.najm_paymob_sub_event(p_secret text, p_event text, p_trigger text, p_sub text,
  p_initial_txn text, p_amount_cents bigint, p_state text, p_next date)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid; pl text; rid uuid; amt int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  if coalesce(p_sub, '') = '' then return 'no_sub'; end if;
  insert into najm_paymob_events(event_id, kind) values (p_event, 'sub') on conflict do nothing;
  if not found then return 'duplicate'; end if;
  select user_id, plan into uid, pl from najm_paymob_subs where sub_id = p_sub;
  if uid is null and coalesce(p_initial_txn, '') <> '' then
    select user_id, plan into uid, pl from najm_payments
    where provider_txn = p_initial_txn and method = 'paymob' and status = 'approved'
    order by (plan = 'wa') limit 1;
    if uid is null then return 'no_user'; end if;
    insert into najm_paymob_subs(user_id, sub_id, plan, state, next_billing) values (uid, p_sub, pl, p_state, p_next)
    on conflict (user_id) do update set sub_id = excluded.sub_id, plan = excluded.plan, state = excluded.state,
      next_billing = excluded.next_billing, updated_at = now();
  end if;
  if uid is null then return 'no_user'; end if;
  update najm_paymob_subs set state = coalesce(nullif(p_state, ''), state), next_billing = coalesce(p_next, next_billing), updated_at = now()
  where sub_id = p_sub;
  if lower(coalesce(p_trigger, '')) <> 'successful transaction' then return 'updated'; end if;
  -- the first charge was granted when it was paid
  if exists(select 1 from najm_payments where user_id = uid and method = 'paymob' and status = 'approved'
            and plan = pl and reviewed_at > now() - interval '20 days') then return 'initial'; end if;
  amt := greatest(coalesce(p_amount_cents, 0) / 100, 0)::int;
  insert into najm_payments(user_id, plan, amount_egp, method, status, months, reference, reviewed_at)
  values (uid, pl, amt, 'paymob', 'approved', 1, 'Paymob subscription ' || p_sub, now()) returning id into rid;
  perform najm_payment_grant(rid);
  return 'renewed';
end $$;

-- 5. The subscription of the signed-in customer, for the cancel route (server only).
create or replace function public.najm_paymob_sub_of(p_secret text, p_user uuid)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  return (select sub_id from najm_paymob_subs where user_id = p_user and coalesce(state, 'active') not in ('canceled', 'cancelled'));
end $$;

create or replace function public.najm_paymob_sub_state(p_secret text, p_sub text, p_state text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  update najm_paymob_subs set state = p_state, updated_at = now() where sub_id = p_sub;
end $$;
