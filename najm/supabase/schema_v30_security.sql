-- Najm v30: security fixes from the 11 Dec 2026 review of the 10 Dec additions.
-- Safe to run again. Functions are rebuilt from their live definitions where only a line changes.

-- ───────────── 1. Two-step verification inside the database ─────────────
-- A user with a verified authenticator counts as signed in only after the code step (aal2).
create or replace function najm_aal_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
grant execute on function najm_aal_ok() to authenticated;

-- Admin rights need the code step too.
create or replace function najm_admin_role() returns text
language sql stable security definer set search_path = public as $$
  select case when p.is_admin and najm_aal_ok() then coalesce(p.admin_role, 'owner') end from najm_profiles p where p.id = auth.uid()
$$;
create or replace function najm_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from najm_profiles where id = auth.uid()), false) and najm_aal_ok()
$$;

-- Account-level actions that outlive a password reset need the code step.
do $$
declare f text; d text;
begin
  foreach f in array array['najm_api_key_create','najm_api_key_revoke','najm_wa_start','najm_request_payout','najm_set_referrer'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f limit 1;
    if d is null or position('najm_aal_ok()' in d) > 0 then continue; end if;
    d := regexp_replace(d, '\mbegin\M', 'begin' || chr(10) || '  if not najm_aal_ok() then raise exception ''MFA_REQUIRED''; end if;', 'i');
    execute d;
  end loop;
end $$;

-- ───────────── 2. WhatsApp add-on row: users may only switch alerts ─────────────
revoke update on najm_wa from authenticated, anon;
grant update (alerts) on najm_wa to authenticated;

-- ───────────── 3. Money functions belong to finance ─────────────
do $$
declare f text; d text;
begin
  foreach f in array array['najm_admin_payout_set','najm_admin_payouts','najm_admin_commission_void','najm_admin_commissions','najm_admin_domain'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f limit 1;
    if d is null or position('najm_is_admin()' in d) = 0 then continue; end if;
    execute replace(d, 'najm_is_admin()', 'najm_admin_can(array[''finance''])');
  end loop;
end $$;

-- Support may not grant stars to themselves.
do $$
declare d text;
begin
  select pg_get_functiondef('public.najm_admin_grant(uuid,integer)'::regprocedure) into d;
  if position('SELF_GRANT' in d) = 0 then
    d := replace(d, 'if r = ''support''', 'if p_user = auth.uid() and r <> ''owner'' then raise exception ''SELF_GRANT''; end if;' || chr(10) || '  if r = ''support''');
    execute d;
  end if;
end $$;

-- ───────────── 4. Plan payments: prices checked on the server, always ─────────────
-- The price list: the owner's override where set, otherwise the defaults in lib/plans.ts.
create or replace function najm_price_doc() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d jsonb := '{"plans":{"start":{"price":499,"credits":3000},"pro":{"price":999,"credits":9000},"business":{"price":2450,"credits":24000}},
  "wa":{"price":1199},"packs":{"p1":{"stars":1000,"price":249},"p3":{"stars":3000,"price":649},"p8":{"stars":8000,"price":1499}}}';
  o jsonb := najm_plans_public(); k text;
begin
  if o is null then return d; end if;
  if jsonb_typeof(o->'plans') = 'object' then
    for k in select jsonb_object_keys(o->'plans') loop
      if d->'plans' ? k then d := jsonb_set(d, array['plans', k], (d #> array['plans', k]) || (o #> array['plans', k])); end if;
    end loop;
  end if;
  if jsonb_typeof(o->'wa') = 'object' then d := jsonb_set(d, '{wa}', (d->'wa') || (o->'wa')); end if;
  if jsonb_typeof(o->'packs') = 'object' and o->'packs' <> '{}'::jsonb then d := jsonb_set(d, '{packs}', o->'packs'); end if;
  return d;
end $$;
revoke execute on function najm_price_doc() from anon, authenticated;

create or replace function najm_payment_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare doc jsonb := najm_price_doc(); base int; expected numeric; m int := coalesce(new.months, 1); pct int;
begin
  if auth.uid() is null then return new; end if;              -- server paths (Paddle webhook) run without a user
  if new.method = 'paddle' then raise exception 'METHOD'; end if; -- card payments are recorded by the verified webhook only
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
    return new;                                                 -- the domain price is checked by finance against the receipt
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

-- Approval: months are 1 or 12, plan stars come from the price list, and nobody but the owner approves their own payment.
do $$
declare d text;
begin
  select pg_get_functiondef('public.najm_review_payment(uuid,boolean,integer)'::regprocedure) into d;
  if position('SELF_REVIEW' in d) = 0 then
    d := replace(d, 'if pay.status <> ''pending'' then raise exception ''already reviewed''; end if;',
      'if pay.status <> ''pending'' then raise exception ''already reviewed''; end if;' || chr(10) ||
      '  if pay.user_id = auth.uid() and najm_admin_role() <> ''owner'' then raise exception ''SELF_REVIEW''; end if;');
    d := replace(d, 'm := greatest(coalesce(pay.months, 1), 1);', 'm := case when coalesce(pay.months, 1) = 12 then 12 else 1 end;');
    d := replace(d, 'added := p_credits * m;', 'added := coalesce((najm_price_doc() #>> array[''plans'', pay.plan, ''credits''])::int, greatest(least(coalesce(p_credits, 0), 50000), 0)) * m;');
    d := replace(d, 'added := greatest(coalesce(pay.stars, 0), 0);', 'added := case when exists (select 1 from jsonb_each(najm_price_doc() -> ''packs'') e where (e.value ->> ''stars'')::int = pay.stars) then pay.stars else 0 end;');
    execute d;
  end if;
end $$;

-- ───────────── 5. Site payments: one Paymob transaction pays one order ─────────────
alter table najm_pay_orders add column if not exists paymob_order text;
create unique index if not exists najm_pay_orders_txn_paid on najm_pay_orders (txn_id) where status = 'paid' and coalesce(txn_id, '') <> '';

drop function if exists najm_pay_set_intention(text, text, text);
create or replace function najm_pay_set_intention(p_secret text, p_ref text, p_intention text, p_order text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_pay_orders set intention_id = p_intention, paymob_order = nullif(left(coalesce(p_order, ''), 40), '') where ref = p_ref;
end $$;

drop function if exists najm_pay_mark(text, text, boolean, bigint, text, text);
create or replace function najm_pay_mark(p_secret text, p_ref text, p_success boolean, p_amount_cents bigint, p_txn text, p_method text, p_order text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null then return jsonb_build_object('error', 'none'); end if;
  if o.status = 'paid' then return jsonb_build_object('status', 'paid', 'new', false); end if;
  -- The signed result must belong to this order: same Paymob order where we know it, and a transaction not used before.
  if o.paymob_order is not null and coalesce(p_order, '') <> o.paymob_order then
    return jsonb_build_object('status', 'mismatch', 'new', false);
  end if;
  if coalesce(p_txn, '') = '' or exists (select 1 from najm_pay_orders x where x.txn_id = p_txn and x.status = 'paid' and x.id <> o.id) then
    return jsonb_build_object('status', 'mismatch', 'new', false);
  end if;
  if p_success and p_amount_cents = round(o.total * 100) then
    update najm_pay_orders set status = 'paid', txn_id = p_txn, method = left(p_method, 40), paid_at = now() where id = o.id;
    insert into najm_events(project_id, owner, type, data, total)
    values (o.project_id, o.owner, 'order', jsonb_build_object('paid', true, 'ref', o.ref, 'method', left(p_method, 40), 'verified', o.verified,
      'items', o.items, 'name', o.customer->>'name', 'phone', o.customer->>'phone', 'address', o.customer->>'address', 'notes', o.customer->>'notes'), o.total);
    return jsonb_build_object('status', 'paid', 'new', true);
  end if;
  if not p_success then update najm_pay_orders set status = 'failed', txn_id = p_txn where id = o.id and status = 'pending'; end if;
  return jsonb_build_object('status', case when p_success then 'mismatch' else 'failed' end, 'new', false);
end $$;
revoke execute on function najm_pay_mark(text, text, boolean, bigint, text, text, text) from public;
grant execute on function najm_pay_mark(text, text, boolean, bigint, text, text, text) to anon, authenticated;
revoke execute on function najm_pay_set_intention(text, text, text, text) from public;
grant execute on function najm_pay_set_intention(text, text, text, text) to anon, authenticated;

-- ───────────── 6. A shared rate limiter for public endpoints (per hashed visitor address) ─────────────
create table if not exists najm_rate (k text not null, at timestamptz not null default now());
create index if not exists najm_rate_k_at on najm_rate (k, at);
alter table najm_rate enable row level security;
revoke all on najm_rate from anon, authenticated;
create or replace function najm_rate_hit(p_secret text, p_key text, p_window_sec int, p_max int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select count(*) into n from najm_rate where k = left(p_key, 120) and at > now() - make_interval(secs => greatest(p_window_sec, 1));
  if n >= p_max then return false; end if;
  insert into najm_rate(k) values (left(p_key, 120));
  if random() < 0.01 then delete from najm_rate where at < now() - interval '2 days'; end if;
  return true;
end $$;
grant execute on function najm_rate_hit(text, text, int, int) to anon, authenticated;

-- ───────────── 7. Visitor events: a flood of visits can't push out orders, and callers learn if it was recorded ─────────────
drop function if exists najm_track(text, text, jsonb, numeric);
create or replace function najm_track(p_slug text, p_type text, p_data jsonb, p_total numeric default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare p najm_projects; recent int;
begin
  if p_type not in ('order','booking','review','contact','whatsapp','visit') then raise exception 'bad type'; end if;
  if pg_column_size(p_data) > 8000 then raise exception 'too large'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null then return false; end if;
  if p_type = 'visit' then
    select count(*) into recent from najm_events where project_id = p.id and type = 'visit' and created_at > now() - interval '1 minute';
    if recent >= 60 then return false; end if;
  else
    select count(*) into recent from najm_events where project_id = p.id and type <> 'visit' and created_at > now() - interval '1 minute';
    if recent >= 30 then return false; end if;
  end if;
  insert into najm_events(project_id, owner, type, data, total) values (p.id, p.owner, p_type, coalesce(p_data,'{}'::jsonb), p_total);
  return true;
end $$;
grant execute on function najm_track(text, text, jsonb, numeric) to anon, authenticated;

-- ───────────── 8. Site assistant: a daily star cap per site ─────────────
create or replace function najm_charge_site_s(p_secret text, p_slug text, p_cost integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare o uuid; ok boolean; spent int;
begin
  if not najm_secret_ok(p_secret) then return false; end if;
  if p_cost <= 0 or p_cost > 50 then return false; end if;
  select owner into o from najm_projects where slug = p_slug and published and archived_at is null limit 1;
  if o is null then return false; end if;
  select coalesce(-sum(delta), 0) into spent from najm_credit_log where user_id = o and reason = 'site chat ' || p_slug and created_at > now() - interval '1 day';
  if spent + p_cost > najm_setting_num('site_chat_daily_stars', 3000) then return false; end if;
  update najm_profiles set credits = credits - p_cost where id = o and credits >= p_cost returning true into ok;
  if ok then insert into najm_credit_log(user_id, delta, reason) values (o, -p_cost, 'site chat '||p_slug); end if;
  return coalesce(ok, false);
end $$;

-- ───────────── 9. Site account codes: a limit per phone or email across all sites ─────────────
do $$
declare d text;
begin
  select pg_get_functiondef('public.najm_site_otp_start(text,text,text,text,text,text)'::regprocedure) into d;
  if position('all sites' in d) = 0 then
    d := replace(d, '  select count(*) into n from najm_site_otp where ip = p_ip',
      '  -- all sites' || chr(10) ||
      '  select count(*) into n from najm_site_otp where target = p_target and created_at > now() - interval ''1 hour'';' || chr(10) ||
      '  if (p_channel = ''email'' and n >= 6) or n >= 10 then return jsonb_build_object(''error'', ''rate''); end if;' || chr(10) ||
      '  select count(*) into n from najm_site_otp where ip = p_ip');
    execute d;
  end if;
end $$;

-- ───────────── 10. Support messages: users cannot relabel their own messages as ours ─────────────
create or replace function najm_support_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not najm_is_admin() and (new.sender is distinct from old.sender or new.user_id is distinct from old.user_id) then
    raise exception 'forbidden';
  end if;
  return new;
end $$;
drop trigger if exists najm_support_guard on najm_support;
create trigger najm_support_guard before update on najm_support for each row execute function najm_support_guard();

-- ───────────── 11. The server-secret check is internal only ─────────────
revoke execute on function najm_secret_ok(text) from public, anon, authenticated;
