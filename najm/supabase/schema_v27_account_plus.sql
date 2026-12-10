-- v27: account plus. Run once in the SQL editor.
--  1. Developer API keys (najm_api_keys) and the single server RPC behind /api/v1 (najm_api).
--  2. Partner commission ledger (najm_commissions), payout requests (najm_payouts) and their RPCs.
-- Two-step verification (TOTP) needs no SQL: it uses Supabase Auth MFA.

-- A numeric setting with a safe fallback (a bad value never breaks the caller).
create or replace function najm_setting_num(p_key text, p_default numeric)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  select value into v from najm_settings where key = p_key;
  if v is null or btrim(v) = '' then return p_default; end if;
  return btrim(v)::numeric;
exception when others then return p_default;
end $$;
revoke all on function najm_setting_num(text, numeric) from public, anon, authenticated;

insert into najm_settings(key, value) values ('commission_rate', '0.20') on conflict (key) do nothing;
insert into najm_settings(key, value) values ('payout_min', '500') on conflict (key) do nothing;
-- Card payments (Paddle) are logged in USD. Commission is always kept in EGP, at this rate.
insert into najm_settings(key, value) values ('usd_egp_rate', '50') on conflict (key) do nothing;

-- ============================================================================================
-- 1. Developer API keys
-- ============================================================================================
create table if not exists najm_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  prefix text not null,                 -- shown in the UI, e.g. najm_sk_3f9a1c
  key_hash text not null unique,        -- sha256 hex of the full key; the key itself is never stored
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  win_start timestamptz,                -- rate limit window (one minute, fixed)
  win_count int not null default 0
);
create index if not exists najm_api_keys_user on najm_api_keys(user_id, created_at desc);
alter table najm_api_keys enable row level security;
-- No policy: the table is reached only through the functions below, so the hash never reaches a browser.

-- Pro, Business (while active) and admins.
create or replace function najm_api_allowed(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin or najm_effective_plan(plan, plan_expires_at) in ('pro','business')
                   from najm_profiles where id = p_user), false)
$$;
revoke all on function najm_api_allowed(uuid) from public, anon, authenticated;

-- Create a key. The full key is returned once and only its hash is kept.
create or replace function najm_api_key_create(p_name text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare k text; nm text := btrim(coalesce(p_name, '')); rid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not najm_api_allowed(auth.uid()) then raise exception 'PLAN'; end if;
  if length(nm) < 1 or length(nm) > 60 then raise exception 'NAME'; end if;
  if (select count(*) from najm_api_keys where user_id = auth.uid() and revoked_at is null) >= 10 then raise exception 'TOO_MANY'; end if;
  k := 'najm_sk_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into najm_api_keys(user_id, name, prefix, key_hash)
  values (auth.uid(), nm, left(k, 14), encode(extensions.digest(k, 'sha256'), 'hex'))
  returning id into rid;
  return jsonb_build_object('id', rid, 'key', k, 'prefix', left(k, 14), 'name', nm);
end $$;
revoke all on function najm_api_key_create(text) from public, anon;
grant execute on function najm_api_key_create(text) to authenticated;

create or replace function najm_api_keys_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'allowed', najm_api_allowed(auth.uid()),
    'keys', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'prefix', prefix, 'created_at', created_at,
                         'last_used_at', last_used_at, 'revoked_at', revoked_at) order by created_at desc)
                      from najm_api_keys where user_id = auth.uid()), '[]'::jsonb))
$$;
revoke all on function najm_api_keys_list() from public, anon;
grant execute on function najm_api_keys_list() to authenticated;

create or replace function najm_api_key_revoke(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update najm_api_keys set revoked_at = now() where id = p_id and user_id = auth.uid() and revoked_at is null;
end $$;
revoke all on function najm_api_key_revoke(uuid) from public, anon;
grant execute on function najm_api_key_revoke(uuid) to authenticated;

-- The one server entry point for /api/v1. The server passes the sha256 of the bearer key and the cron secret.
-- Checks the key, the plan and the rate limit, then runs one read for the key's owner only.
-- Returns {status, limit, remaining, reset, data}. status: ok | invalid | plan | rate | not_found | bad_request.
create or replace function najm_api(p_secret text, p_hash text, p_op text, p_project uuid default null,
                                    p_since timestamptz default null, p_limit int default 50, p_type text default 'order')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare lim constant int := 120; k najm_api_keys; uid uuid; rst bigint; rem int; d jsonb; pr najm_projects; n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status', 'invalid'); end if;
  update najm_api_keys set
      win_count = case when win_start is not null and win_start > now() - interval '1 minute' then win_count + 1 else 1 end,
      win_start = case when win_start is not null and win_start > now() - interval '1 minute' then win_start else now() end,
      last_used_at = now()
    where key_hash = p_hash and revoked_at is null
    returning * into k;
  if k.id is null then return jsonb_build_object('status', 'invalid'); end if;
  uid := k.user_id;
  rst := extract(epoch from k.win_start + interval '1 minute')::bigint;
  rem := greatest(lim - k.win_count, 0);
  if k.win_count > lim then return jsonb_build_object('status', 'rate', 'limit', lim, 'remaining', 0, 'reset', rst); end if;
  if not najm_api_allowed(uid) or coalesce((select suspended from najm_profiles where id = uid), false) then
    return jsonb_build_object('status', 'plan', 'limit', lim, 'remaining', rem, 'reset', rst);
  end if;

  if p_op = 'me' then
    select jsonb_build_object('id', p.id, 'email', u.email, 'name', p.full_name, 'company', p.company,
             'plan', najm_effective_plan(p.plan, p.plan_expires_at), 'plan_expires_at', p.plan_expires_at, 'stars', p.credits)
      into d from najm_profiles p join auth.users u on u.id = p.id where p.id = uid;
  elsif p_op = 'projects' then
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug, 'kind', kind, 'published', published,
             'domain', domain, 'archived', archived_at is not null, 'created_at', created_at, 'updated_at', updated_at)
             order by updated_at desc), '[]'::jsonb)
      into d from najm_projects where owner = uid;
  elsif p_op = 'project' then
    select * into pr from najm_projects where id = p_project and owner = uid;
    if pr.id is null then return jsonb_build_object('status', 'not_found', 'limit', lim, 'remaining', rem, 'reset', rst); end if;
    d := jsonb_build_object('id', pr.id, 'name', pr.name, 'slug', pr.slug, 'kind', pr.kind, 'published', pr.published,
           'published_at', pr.published_at, 'domain', pr.domain, 'archived', pr.archived_at is not null,
           'created_at', pr.created_at, 'updated_at', pr.updated_at);
  elsif p_op = 'orders' then
    if not exists(select 1 from najm_projects where id = p_project and owner = uid) then
      return jsonb_build_object('status', 'not_found', 'limit', lim, 'remaining', rem, 'reset', rst);
    end if;
    if p_type is not null and p_type <> 'all' and p_type not in ('order','booking','review','contact','whatsapp','visit') then
      return jsonb_build_object('status', 'bad_request', 'limit', lim, 'remaining', rem, 'reset', rst);
    end if;
    n := least(greatest(coalesce(p_limit, 50), 1), 200);
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'type', e.type, 'status', e.status, 'total', e.total,
             'data', e.data, 'created_at', e.created_at) order by e.created_at desc, e.id desc), '[]'::jsonb)
      into d from (
        select * from najm_events
        where project_id = p_project and owner = uid
          and (p_type is null or p_type = 'all' or type = p_type)
          and (p_since is null or created_at > p_since)
        order by created_at desc, id desc limit n) e;
  else
    return jsonb_build_object('status', 'bad_request', 'limit', lim, 'remaining', rem, 'reset', rst);
  end if;
  return jsonb_build_object('status', 'ok', 'limit', lim, 'remaining', rem, 'reset', rst, 'data', d);
end $$;
revoke all on function najm_api(text, text, text, uuid, timestamptz, int, text) from public;
grant execute on function najm_api(text, text, text, uuid, timestamptz, int, text) to anon, authenticated;

-- ============================================================================================
-- 2. Partner commission (cash) and payouts
-- ============================================================================================
create table if not exists najm_commissions (
  id bigint generated always as identity primary key,
  referrer uuid not null references auth.users(id) on delete cascade,
  referred uuid not null references auth.users(id) on delete cascade,
  payment_id uuid not null unique references najm_payments(id) on delete cascade,   -- once per payment
  base_egp numeric(12,2) not null,
  rate numeric(5,4) not null,
  amount_egp numeric(12,2) not null,
  status text not null default 'earned' check (status in ('earned','void')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists najm_commissions_ref on najm_commissions(referrer, created_at desc);
alter table najm_commissions enable row level security;
drop policy if exists najm_commissions_sel on najm_commissions;
create policy najm_commissions_sel on najm_commissions for select using (referrer = auth.uid() or najm_is_admin());

create table if not exists najm_payouts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_egp numeric(12,2) not null check (amount_egp > 0),
  details text not null,                  -- wallet number or InstaPay handle, never a card number
  status text not null default 'requested' check (status in ('requested','paid','rejected')),
  reference text,                         -- the admin's transfer reference
  admin_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
create index if not exists najm_payouts_user on najm_payouts(user_id, created_at desc);
create unique index if not exists najm_payouts_one_open on najm_payouts(user_id) where status = 'requested';
alter table najm_payouts enable row level security;
drop policy if exists najm_payouts_sel on najm_payouts;
create policy najm_payouts_sel on najm_payouts for select using (user_id = auth.uid() or najm_is_admin());
-- No insert/update policies: everything goes through the functions below.

-- When a payment becomes approved, credit the referrer once. Never blocks the payment itself.
create or replace function najm_commission_tg()
returns trigger language plpgsql security definer set search_path = public as $$
declare ref uuid; joined timestamptz; r numeric; base numeric; amt numeric; cid bigint;
begin
  if new.status <> 'approved' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'approved' then return new; end if;
  if new.plan = 'domain' then return new; end if;                 -- domains are a pass-through cost, no commission
  select referred_by, created_at into ref, joined from najm_profiles where id = new.user_id;
  if ref is null or ref = new.user_id then return new; end if;     -- not referred, or self-referral
  if joined is null or joined > new.created_at then return new; end if;   -- account created after the payment
  r := least(greatest(najm_setting_num('commission_rate', 0.20), 0), 0.5);
  if r <= 0 then return new; end if;
  base := coalesce(new.amount_egp, 0);
  if new.method = 'paddle' then base := base * greatest(najm_setting_num('usd_egp_rate', 50), 0); end if;
  if base <= 0 then return new; end if;
  amt := round(base * r, 2);
  insert into najm_commissions(referrer, referred, payment_id, base_egp, rate, amount_egp)
  values (ref, new.user_id, new.id, round(base, 2), r, amt)
  on conflict (payment_id) do nothing
  returning id into cid;
  if cid is not null then
    perform najm_notify(ref, 'referral', 'عمولة جديدة من دعوتك',
      'أُضيفت ' || to_char(amt, 'FM999999990.00') || ' جنيه إلى رصيد عمولاتك بعد اشتراك أحد من دعوتهم.', '/account?tab=referral');
  end if;
  return new;
exception when others then
  raise warning 'najm_commission_tg: %', sqlerrm;
  return new;
end $$;
revoke all on function najm_commission_tg() from public, anon, authenticated;
drop trigger if exists najm_commission on najm_payments;
create trigger najm_commission after insert or update of status on najm_payments
  for each row execute function najm_commission_tg();

-- Balance of one partner: earned (not void) minus open and paid payouts. Rejected payouts return to the balance.
create or replace function najm_commission_balance(p_user uuid)
returns table(earned numeric, pending numeric, paid numeric, balance numeric)
language sql stable security definer set search_path = public as $$
  with e as (select coalesce(sum(amount_egp), 0) v from najm_commissions where referrer = p_user and status = 'earned'),
       q as (select coalesce(sum(amount_egp) filter (where status = 'requested'), 0) pend,
                    coalesce(sum(amount_egp) filter (where status = 'paid'), 0) pd from najm_payouts where user_id = p_user)
  select e.v, q.pend, q.pd, e.v - q.pend - q.pd from e, q
$$;
revoke all on function najm_commission_balance(uuid) from public, anon, authenticated;

create or replace function najm_my_commissions()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into b from najm_commission_balance(auth.uid());
  return jsonb_build_object(
    'earned', b.earned, 'pending', b.pending, 'paid', b.paid, 'balance', b.balance,
    'min', najm_setting_num('payout_min', 500),
    'rate', least(greatest(najm_setting_num('commission_rate', 0.20), 0), 0.5),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'amount', c.amount_egp, 'base', c.base_egp, 'status', c.status,
                 'plan', p.plan, 'created_at', c.created_at) order by c.created_at desc)
               from (select * from najm_commissions where referrer = auth.uid() order by created_at desc limit 50) c
               left join najm_payments p on p.id = c.payment_id), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'amount', amount_egp, 'status', status, 'reference', reference,
                 'note', admin_note, 'created_at', created_at, 'decided_at', decided_at) order by created_at desc)
               from (select * from najm_payouts where user_id = auth.uid() order by created_at desc limit 20) x), '[]'::jsonb));
end $$;
revoke all on function najm_my_commissions() from public, anon;
grant execute on function najm_my_commissions() to authenticated;

-- Ask for the whole balance to be paid. Najm never sends money by itself: an admin pays by hand and marks it paid.
create or replace function najm_request_payout(p_details text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare d text := btrim(coalesce(p_details, '')); b record; mn numeric; pid bigint;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if length(d) < 5 or length(d) > 300 then raise exception 'DETAILS'; end if;
  -- no card numbers: refuse any run of 13 or more digits, spaces, dots and dashes ignored
  if regexp_replace(d, '[\s.\-]', '', 'g') ~ '[0-9]{13,}' then raise exception 'CARD'; end if;
  perform pg_advisory_xact_lock(hashtext('najm_payout:' || auth.uid()::text));
  if exists(select 1 from najm_payouts where user_id = auth.uid() and status = 'requested') then raise exception 'OPEN'; end if;
  select * into b from najm_commission_balance(auth.uid());
  mn := najm_setting_num('payout_min', 500);
  if b.balance < mn then raise exception 'MIN'; end if;
  insert into najm_payouts(user_id, amount_egp, details) values (auth.uid(), round(b.balance, 2), d) returning id into pid;
  perform najm_notify_admins('payout', 'طلب صرف عمولة', to_char(b.balance, 'FM999999990.00') || ' EGP', '/admin/payouts');
  return jsonb_build_object('id', pid, 'amount', round(b.balance, 2));
end $$;
revoke all on function najm_request_payout(text) from public, anon;
grant execute on function najm_request_payout(text) to authenticated;

-- Admin: payout requests with who asked and their current balance.
create or replace function najm_admin_payouts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'user_id', x.user_id, 'name', p.full_name, 'email', u.email, 'phone', p.phone,
      'amount', x.amount_egp, 'details', x.details, 'status', x.status, 'reference', x.reference, 'note', x.admin_note,
      'created_at', x.created_at, 'decided_at', x.decided_at,
      'earned', (select earned from najm_commission_balance(x.user_id)),
      'referred', (select count(*) from najm_profiles r where r.referred_by = x.user_id))
    order by (x.status = 'requested') desc, x.created_at desc)
    from (select * from najm_payouts order by created_at desc limit 500) x
    left join najm_profiles p on p.id = x.user_id
    left join auth.users u on u.id = x.user_id), '[]'::jsonb);
end $$;
revoke all on function najm_admin_payouts() from public, anon;
grant execute on function najm_admin_payouts() to authenticated;

-- Admin: mark a request paid (with the transfer reference) or rejected.
create or replace function najm_admin_payout_set(p_id bigint, p_status text, p_reference text, p_note text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare x najm_payouts; ref text := nullif(btrim(coalesce(p_reference, '')), ''); nt text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('paid','rejected') then raise exception 'bad status'; end if;
  select * into x from najm_payouts where id = p_id for update;
  if x.id is null then raise exception 'not found'; end if;
  if x.status <> 'requested' then raise exception 'ALREADY'; end if;
  if p_status = 'paid' and (ref is null or length(ref) < 3) then raise exception 'REFERENCE'; end if;
  update najm_payouts set status = p_status, reference = left(ref, 120), admin_note = left(nt, 500),
    decided_at = now(), decided_by = auth.uid() where id = p_id;
  if p_status = 'paid' then
    perform najm_notify(x.user_id, 'payout', 'صُرفت عمولتك',
      'حوّلنا ' || to_char(x.amount_egp, 'FM999999990.00') || ' جنيه إلى وسيلة الصرف التي أرسلتها. رقم المرجع: ' || left(ref, 120), '/account?tab=referral');
  else
    perform najm_notify(x.user_id, 'payout', 'تعذّر صرف العمولة',
      'لم نتمكن من إتمام طلب الصرف' || coalesce(': ' || left(nt, 300), '.') || ' عاد المبلغ إلى رصيدك.', '/account?tab=referral');
  end if;
end $$;
revoke all on function najm_admin_payout_set(bigint, text, text, text) from public, anon;
grant execute on function najm_admin_payout_set(bigint, text, text, text) to authenticated;

-- Admin: void a commission (for example after a refund). It leaves the partner's balance.
create or replace function najm_admin_commission_void(p_id bigint, p_note text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  update najm_commissions set status = 'void', note = left(nullif(btrim(coalesce(p_note, '')), ''), 300) where id = p_id and status = 'earned';
end $$;
revoke all on function najm_admin_commission_void(bigint, text) from public, anon;
grant execute on function najm_admin_commission_void(bigint, text) to authenticated;

create or replace function najm_admin_commissions()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'referrer', c.referrer, 'referrer_email', u1.email,
      'referred_email', u2.email, 'plan', p.plan, 'method', p.method, 'base', c.base_egp, 'rate', c.rate, 'amount', c.amount_egp,
      'status', c.status, 'note', c.note, 'created_at', c.created_at) order by c.created_at desc)
    from (select * from najm_commissions order by created_at desc limit 300) c
    left join auth.users u1 on u1.id = c.referrer
    left join auth.users u2 on u2.id = c.referred
    left join najm_payments p on p.id = c.payment_id), '[]'::jsonb);
end $$;
revoke all on function najm_admin_commissions() from public, anon;
grant execute on function najm_admin_commissions() to authenticated;
