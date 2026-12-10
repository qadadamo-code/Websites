-- v26: admin console additions. Run once in the SQL editor (idempotent, safe to re-run).
--   1. Admin roles (owner / support / finance) and server-side role checks on sensitive RPCs
--   2. Monthly churn figure for the overview
--   3. AI cost and margin per subscriber (estimates)
--   4. Plan price / star overrides kept in najm_settings ('plans_override') + a public read RPC
--      + a guard on najm_payments so a transfer row must carry the price the customer was shown
--   5. najm_admin_delete_user (was called by the UI but did not exist)
-- Nothing here changes existing data except: admin_role = 'owner' for every current admin.

-- ───────────────────────────── 1. Roles ─────────────────────────────
alter table najm_profiles add column if not exists admin_role text;
alter table najm_profiles drop constraint if exists najm_profiles_admin_role_chk;
alter table najm_profiles add constraint najm_profiles_admin_role_chk check (admin_role is null or admin_role in ('owner', 'support', 'finance'));
update najm_profiles set admin_role = 'owner' where is_admin and admin_role is null;

-- Role of the caller: null for non-admins. An admin with no role set counts as owner, so admins
-- created later by hand keep today's full access until an owner gives them a narrower role.
create or replace function najm_admin_role() returns text
language sql stable security definer set search_path = public as $$
  select case when p.is_admin then coalesce(p.admin_role, 'owner') end from najm_profiles p where p.id = auth.uid()
$$;

-- True for owners, and for admins whose role is in p_roles.
create or replace function najm_admin_can(p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(r = 'owner' or r = any(coalesce(p_roles, '{}'::text[])), false) from (select najm_admin_role() as r) x
$$;

-- Owner sets the role of another admin. An owner cannot change their own role, so at least one owner always remains.
create or replace function najm_admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if najm_admin_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_role is null or p_role not in ('owner', 'support', 'finance') then raise exception 'BAD_ROLE'; end if;
  if p_user is null or p_user = auth.uid() then raise exception 'SELF'; end if;
  update najm_profiles set admin_role = p_role where id = p_user and is_admin;
  if not found then raise exception 'NOT_ADMIN'; end if;
  insert into najm_admin_log(admin, action, target, detail) values (auth.uid(), 'set_role', p_user::text, p_role);
end $$;

-- Grant stars: owner, or support up to 5,000 per grant (refunds and goodwill). Finance cannot.
create or replace function najm_admin_grant(p_user uuid, p_credits integer) returns void
language plpgsql security definer set search_path = public as $$
declare r text := najm_admin_role();
begin
  if r is null or r not in ('owner', 'support') then raise exception 'forbidden'; end if;
  if r = 'support' and (p_credits is null or p_credits <= 0 or p_credits > 5000) then raise exception 'LIMIT'; end if;
  update najm_profiles set credits = credits + p_credits where id = p_user;
  insert into najm_credit_log(user_id, delta, reason) values (p_user, p_credits, 'admin grant');
end $$;

-- Set plan: owner only (same body as before).
create or replace function najm_admin_set_plan(p_user uuid, p_plan text, p_days integer, p_credits integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if najm_admin_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  update najm_profiles set plan = p_plan,
    plan_expires_at = case when p_plan = 'free' then null else now() + make_interval(days => greatest(p_days, 1)) end,
    credits = credits + greatest(p_credits, 0) where id = p_user;
  insert into najm_credit_log(user_id, delta, reason) values (p_user, greatest(p_credits, 0), 'admin plan ' || p_plan);
  perform najm_notify(p_user, 'plan', 'تم تحديث باقتك', 'باقتك الحالية: ' || p_plan, '/account?tab=plan');
end $$;

-- Suspend: owner or support (same body as before).
create or replace function najm_admin_suspend(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  update najm_profiles set suspended = p_on where id = p_user and not is_admin;
  if p_on then update najm_projects set published = false where owner = p_user; end if;
end $$;

-- Project actions: owner or support (same body as before).
create or replace function najm_admin_project(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  if p_action = 'unpublish' then update najm_projects set published = false where id = p_id;
  elsif p_action = 'archive' then update najm_projects set published = false, archived_at = now() where id = p_id;
  elsif p_action = 'restore' then update najm_projects set archived_at = null where id = p_id;
  else raise exception 'UNKNOWN'; end if;
end $$;

-- Edit user: owner or support; changing the star balance is owner only (same body as before).
create or replace function najm_admin_update_user(p_user uuid, p_name text, p_phone text, p_company text, p_credits integer) returns void
language plpgsql security definer set search_path = public as $$
declare old int;
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  select credits into old from najm_profiles where id = p_user;
  if not found then raise exception 'not found'; end if;
  if p_credits is not null and greatest(p_credits, 0) <> old and najm_admin_role() <> 'owner' then raise exception 'forbidden'; end if;
  update najm_profiles set full_name = nullif(trim(p_name), ''), phone = nullif(trim(p_phone), ''), company = nullif(trim(p_company), ''),
    credits = coalesce(greatest(p_credits, 0), credits) where id = p_user;
  if p_credits is not null and greatest(p_credits, 0) <> old then
    insert into najm_credit_log(user_id, delta, reason) values (p_user, greatest(p_credits, 0) - old, 'admin adjust');
  end if;
end $$;

-- Review payment: owner or finance (same body as before).
create or replace function najm_review_payment(p_id uuid, p_approve boolean, p_credits integer) returns void
language plpgsql security definer set search_path = public as $$
declare pay najm_payments; m int; added int;
begin
  if not najm_admin_can(array['finance']) then raise exception 'forbidden'; end if;
  select * into pay from najm_payments where id = p_id for update;
  if pay.status <> 'pending' then raise exception 'already reviewed'; end if;
  update najm_payments set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now() where id = p_id;
  if not p_approve then
    perform najm_notify(pay.user_id, 'payment', 'تعذّر تأكيد التحويل', 'راجعنا الإيصال ولم نجد التحويل. تواصل معنا عبر الدعم الفني لحل المشكلة.', '/account?tab=payments');
    return;
  end if;
  m := greatest(coalesce(pay.months, 1), 1);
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
    added := greatest(coalesce(pay.stars, 0), 0);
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
    added := p_credits * m;
    update najm_profiles set credits = credits + added, plan = pay.plan,
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => 30 * m)
    where id = pay.user_id;
    update najm_projects set archived_at = null where owner = pay.user_id;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, added, 'payment '||pay.plan);
  end if;
  perform najm_notify(pay.user_id, 'payment', 'تم تفعيل باقتك', 'فُعّلت باقتك وأُضيفت النجوم إلى رصيدك.', '/account?tab=plan');
end $$;

-- Coupons: every admin can read them, only owners create, pause or delete them.
drop policy if exists najm_coupons_admin on najm_coupons;
drop policy if exists najm_coupons_sel on najm_coupons;
drop policy if exists najm_coupons_owner on najm_coupons;
create policy najm_coupons_sel on najm_coupons for select using (najm_is_admin());
create policy najm_coupons_owner on najm_coupons for all using (najm_admin_can('{}'::text[])) with check (najm_admin_can('{}'::text[]));

-- ───────────────────────────── 2. Churn ─────────────────────────────
-- Base: paying subscribers (at least one approved plan payment, transfer or card, made before the window)
-- whose plan was still running at the start of the window. Churned: those whose plan has since expired
-- and was not renewed (expiry is still in the past). Admin-granted and coupon-only plans are not counted.
create or replace function najm_admin_churn(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ws timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366)); b int; c int;
begin
  if not najm_admin_can(array['finance']) then raise exception 'forbidden'; end if;
  select count(*), count(*) filter (where p.plan_expires_at <= now()) into b, c
  from najm_profiles p
  where p.plan in ('start', 'pro', 'business') and not p.is_admin and p.plan_expires_at > ws
    and exists(select 1 from najm_payments y where y.user_id = p.id and y.status = 'approved'
               and y.plan in ('start', 'pro', 'business') and coalesce(y.reviewed_at, y.created_at) < ws);
  return jsonb_build_object('base', b, 'churned', c, 'rate', case when b > 0 then round(c * 100.0 / b, 1) end, 'window_start', ws);
end $$;

-- ───────────────────────────── 3. AI cost and margin ─────────────────────────────
-- Estimates only. Stars used = every star spent in the window except admin adjustments (refunded
-- runs still cost us the AI call, so refunds are not subtracted). Cost = stars / p_stars_per_usd
-- (lib/models.ts prices a build at about gateway cost x 4,250). Revenue = approved payments in the
-- window, domains excluded (they are a pass-through cost); card rows (method 'paddle') are USD.
create or replace function najm_admin_ai_costs(p_days integer default 30, p_stars_per_usd numeric default 4250, p_egp_per_usd numeric default 52)
returns table(user_id uuid, email text, full_name text, plan text, stars_spent bigint, cost_usd numeric, cost_egp numeric,
              revenue_egp numeric, revenue_usd numeric, revenue_total_egp numeric, margin_pct numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  ws timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366));
  spu numeric := greatest(coalesce(p_stars_per_usd, 4250), 1);
  rate numeric := greatest(coalesce(p_egp_per_usd, 52), 0.01);
begin
  if not najm_admin_can(array['finance']) then raise exception 'forbidden'; end if;
  return query
  with s as (
    select l.user_id as uid, (-sum(l.delta))::bigint as st from najm_credit_log l
    where l.delta < 0 and l.created_at >= ws and l.reason not like 'admin%' group by l.user_id
  ), r as (
    select y.user_id as uid,
      coalesce(sum(y.amount_egp) filter (where y.method <> 'paddle'), 0)::numeric as egp,
      coalesce(sum(y.amount_egp) filter (where y.method = 'paddle'), 0)::numeric as usd
    from najm_payments y
    where y.status = 'approved' and y.plan <> 'domain' and coalesce(y.reviewed_at, y.created_at) >= ws group by y.user_id
  ), u as (select s.uid from s union select r.uid from r)
  select u.uid, au.email::text, pr.full_name, najm_effective_plan(pr.plan, pr.plan_expires_at),
    coalesce(s.st, 0)::bigint,
    round(coalesce(s.st, 0) / spu, 4),
    round(coalesce(s.st, 0) / spu * rate, 2),
    coalesce(r.egp, 0), coalesce(r.usd, 0),
    round(coalesce(r.egp, 0) + coalesce(r.usd, 0) * rate, 2),
    case when coalesce(r.egp, 0) + coalesce(r.usd, 0) > 0 then
      round(((coalesce(r.egp, 0) + coalesce(r.usd, 0) * rate) - coalesce(s.st, 0) / spu * rate) * 100 / (coalesce(r.egp, 0) + coalesce(r.usd, 0) * rate), 1)
    end
  from u
  left join s on s.uid = u.uid
  left join r on r.uid = u.uid
  left join najm_profiles pr on pr.id = u.uid
  left join auth.users au on au.id = u.uid
  order by 5 desc, 10 desc;
end $$;

-- ───────────────────────────── 4. Plan price overrides ─────────────────────────────
-- Stored as JSON text in najm_settings under 'plans_override':
--   {"plans": {"start": {"price": 499, "credits": 3000}, ...}, "packs": {"p1": {"stars": 1000, "price": 249}, ...}, "wa": {"price": 1199}, "updated_at": "..."}
-- najm_settings has RLS with no policies (it also holds cron_secret): only these functions touch the override.

-- Public read: returns the override document only (never any other key), or null when there is none.
create or replace function najm_plans_public() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  select value into v from najm_settings where key = 'plans_override';
  if v is null then return null; end if;
  begin return v::jsonb; exception when others then return null; end;
end $$;
grant execute on function najm_plans_public() to anon, authenticated;

-- Owner saves the override (validated and normalised). null or {} removes it (back to lib/plans.ts defaults).
create or replace function najm_admin_set_plans(p_doc jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; pr int; cr int; st int; seen int[] := '{}';
  out_plans jsonb := '{}'; out_packs jsonb := '{}'; out_wa jsonb := null; doc jsonb;
begin
  if najm_admin_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_doc is null or p_doc = '{}'::jsonb then
    delete from najm_settings where key = 'plans_override';
    insert into najm_admin_log(admin, action, target, detail) values (auth.uid(), 'plans_override', null, 'reset to defaults');
    return null;
  end if;
  for k, v in select * from jsonb_each(coalesce(p_doc -> 'plans', '{}'::jsonb)) loop
    if k not in ('start', 'pro', 'business') then raise exception 'BAD_PLAN'; end if;
    pr := (v ->> 'price')::int; cr := (v ->> 'credits')::int;
    if pr is null or pr < 1 or pr > 1000000 or cr is null or cr < 0 or cr > 10000000 then raise exception 'BAD_VALUE'; end if;
    out_plans := out_plans || jsonb_build_object(k, jsonb_build_object('price', pr, 'credits', cr));
  end loop;
  for k, v in select * from jsonb_each(coalesce(p_doc -> 'packs', '{}'::jsonb)) loop
    if k not in ('p1', 'p3', 'p8') then raise exception 'BAD_PACK'; end if;
    pr := (v ->> 'price')::int; st := (v ->> 'stars')::int;
    if pr is null or pr < 1 or pr > 1000000 or st is null or st < 1 or st > 10000000 then raise exception 'BAD_VALUE'; end if;
    if st = any(seen) then raise exception 'DUPLICATE_PACK'; end if; -- a pack payment is matched by its star count
    seen := seen || st;
    out_packs := out_packs || jsonb_build_object(k, jsonb_build_object('stars', st, 'price', pr));
  end loop;
  if p_doc ? 'wa' then
    pr := (p_doc #>> '{wa,price}')::int;
    if pr is null or pr < 1 or pr > 1000000 then raise exception 'BAD_VALUE'; end if;
    out_wa := jsonb_build_object('price', pr);
  end if;
  doc := jsonb_build_object('plans', out_plans, 'packs', out_packs, 'updated_at', now())
    || case when out_wa is null then '{}'::jsonb else jsonb_build_object('wa', out_wa) end;
  insert into najm_settings(key, value) values ('plans_override', doc::text)
    on conflict (key) do update set value = excluded.value;
  insert into najm_admin_log(admin, action, target, detail) values (auth.uid(), 'plans_override', null, left(doc::text, 300));
  return doc;
end $$;

-- Guard: customers insert their own transfer payment rows (policy najm_payments_ins). When an override
-- exists for the item, the row's amount must equal the price the billing page shows for it (annual = 10
-- months, minus a valid discount coupon, 1 EGP rounding tolerance). Otherwise the insert fails with
-- PRICE_CHANGED and the page asks the customer to reload. Card rows, admin inserts and server-side
-- inserts (no signed-in user) are not checked. Items without an override keep today's behaviour.
create or replace function najm_payment_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare doc jsonb; base int; expected numeric; m int := coalesce(new.months, 1); pct int;
begin
  if new.method = 'paddle' or auth.uid() is null or najm_is_admin() then return new; end if;
  doc := najm_plans_public();
  if doc is null then return new; end if;
  if new.plan in ('start', 'pro', 'business') then
    base := (doc #>> array['plans', new.plan, 'price'])::int;
    if base is null then return new; end if;
    if m not in (1, 12) then raise exception 'PRICE_CHANGED'; end if;
    expected := base * case when m = 12 then 10 else 1 end; -- ANNUAL_PAID_MONTHS in lib/plans.ts
  elsif new.plan = 'wa' then
    base := (doc #>> '{wa,price}')::int;
    if base is null then return new; end if;
    if m <> 1 then raise exception 'PRICE_CHANGED'; end if;
    expected := base;
  elsif new.plan = 'pack' then
    if jsonb_typeof(doc -> 'packs') is distinct from 'object' or doc -> 'packs' = '{}'::jsonb then return new; end if;
    select (e.value ->> 'price')::int into base from jsonb_each(doc -> 'packs') e where (e.value ->> 'stars')::int = new.stars limit 1;
    if base is null or m <> 1 then raise exception 'PRICE_CHANGED'; end if;
    expected := base;
  else
    return new; -- domains and anything else: unchanged
  end if;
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
drop trigger if exists najm_payment_guard on najm_payments;
create trigger najm_payment_guard before insert on najm_payments for each row execute function najm_payment_guard();

-- ───────────────────────────── 5. Delete user ─────────────────────────────
-- What is kept after a deletion, for accounting: the e-mail, approved payments and domains.
create table if not exists najm_deleted_users (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  email text,
  deleted_by uuid,
  deleted_at timestamptz not null default now(),
  snapshot jsonb not null default '{}'
);
alter table najm_deleted_users enable row level security;
drop policy if exists najm_deleted_users_sel on najm_deleted_users;
create policy najm_deleted_users_sel on najm_deleted_users for select using (najm_admin_can(array['finance']));

-- Owner only. p_confirm must be the user's e-mail, typed (the UI asks for it).
-- Refuses: yourself, other admins, users with pending payments, users with a live card subscription
-- (Paddle would keep charging them), and accounts shared with another app on this database
-- (any non-Najm table that references auth.users, Wakeelak employees, ERP employees or site admins with the same e-mail).
-- Deletes: every project of the user (and, by cascade, its messages, versions, records, events, members, payment
-- keys and orders), then the auth user, which cascades to the profile, payments, credit log, support chat,
-- notifications, WhatsApp, domains and the rest. Files in storage are not removed.
create or replace function najm_admin_delete_user(p_user uuid, p_confirm text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text; prof najm_profiles; fk record; hit boolean; nproj int; snap jsonb;
begin
  if najm_admin_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_user is null or p_user = auth.uid() then raise exception 'SELF'; end if;
  select u.email::text into em from auth.users u where u.id = p_user;
  if not found then raise exception 'NOT_FOUND'; end if;
  if em is null or p_confirm is null or lower(trim(p_confirm)) <> lower(trim(em)) then raise exception 'CONFIRM_MISMATCH'; end if;
  select * into prof from najm_profiles where id = p_user;
  if coalesce(prof.is_admin, false) then raise exception 'IS_ADMIN'; end if;
  if exists(select 1 from najm_payments where user_id = p_user and status = 'pending') then raise exception 'PENDING_PAYMENTS'; end if;
  if prof.paddle_subscription_id is not null and coalesce(prof.paddle_status, '') in ('active', 'trialing', 'past_due', 'paused') then
    raise exception 'ACTIVE_CARD_SUBSCRIPTION';
  end if;

  -- the auth user may belong to another app that shares this database
  for fk in
    select c.conrelid::regclass::text as tbl, a.attname::text as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and n.nspname <> 'auth'
      and not (n.nspname = 'public' and t.relname like 'najm\_%')
  loop
    execute format('select exists(select 1 from %s where %I = $1)', fk.tbl, fk.col) into hit using p_user;
    if hit then raise exception 'SHARED_ACCOUNT %', fk.tbl; end if;
  end loop;
  if exists(select 1 from information_schema.columns where table_schema = 'wakeelak' and table_name = 'employees' and column_name = 'auth_user_id') then
    execute 'select exists(select 1 from wakeelak.employees where auth_user_id = $1)' into hit using p_user;
    if hit then raise exception 'SHARED_ACCOUNT wakeelak.employees'; end if;
  end if;
  if exists(select 1 from information_schema.columns where table_schema = 'erp' and table_name = 'employees' and column_name = 'email') then
    execute 'select exists(select 1 from erp.employees where lower(email) = lower($1))' into hit using em;
    if hit then raise exception 'SHARED_ACCOUNT erp.employees'; end if;
  end if;
  if exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'site_admins' and column_name = 'email') then
    execute 'select exists(select 1 from public.site_admins where lower(email) = lower($1))' into hit using em;
    if hit then raise exception 'SHARED_ACCOUNT site_admins'; end if;
  end if;

  select count(*) into nproj from najm_projects where owner = p_user;
  snap := jsonb_build_object(
    'plan', prof.plan, 'plan_expires_at', prof.plan_expires_at, 'created_at', prof.created_at, 'projects', nproj,
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'plan', y.plan, 'amount', y.amount_egp, 'method', y.method,
                  'reference', y.reference, 'months', y.months, 'coupon', y.coupon, 'domain', y.domain, 'created_at', y.created_at, 'reviewed_at', y.reviewed_at)), '[]'::jsonb)
                 from najm_payments y where y.user_id = p_user and y.status = 'approved'),
    'domains', (select coalesce(jsonb_agg(jsonb_build_object('domain', d.domain, 'status', d.status, 'price_egp', d.price_egp, 'expires_at', d.expires_at)), '[]'::jsonb)
                from najm_domains d where d.user_id = p_user));
  insert into najm_deleted_users(user_id, email, deleted_by, snapshot) values (p_user, em, auth.uid(), snap);

  delete from najm_projects where owner = p_user;          -- cascades to everything hanging off the projects
  delete from najm_pay_orders where owner = p_user;        -- no FK to the user on these
  delete from najm_pay_keys where owner = p_user;
  delete from najm_wa_otp where user_id = p_user;
  delete from auth.users where id = p_user;                -- cascades to the profile and every user table

  insert into najm_admin_log(admin, action, target, detail) values (auth.uid(), 'delete_user', p_user::text, left(em || ' · ' || nproj || ' projects', 300));
  return jsonb_build_object('ok', true, 'projects', nproj);
end $$;
