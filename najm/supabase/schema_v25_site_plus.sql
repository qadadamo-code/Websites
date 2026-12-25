-- Note (11 Dec 2026): drafts are written and applied only by the owner and editor members (najm_member_edits, defined in v29),
-- matching the live database. Run v29 before re-running this file on a fresh database.
-- v25: (1) drafts: an AI edit can wait as a draft before it replaces the live site,
--      (2) customer accounts for published sites (phone or email + one-time code, per site, not Supabase Auth users).
-- Run once in the SQL editor. Safe to run again.

------------------------------------------------------------------------------------------------
-- 1. Drafts
------------------------------------------------------------------------------------------------
create table if not exists najm_drafts (
  project_id uuid primary key references najm_projects(id) on delete cascade,
  html text not null,
  prompt text,
  created_by uuid,
  base_at timestamptz,               -- najm_projects.updated_at when the draft started (to warn when the live site changed since)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table najm_drafts enable row level security;
drop policy if exists najm_drafts_sel on najm_drafts;
drop policy if exists najm_drafts_ins on najm_drafts;
drop policy if exists najm_drafts_upd on najm_drafts;
drop policy if exists najm_drafts_del on najm_drafts;
create policy najm_drafts_sel on najm_drafts for select using (najm_owns(project_id) or najm_member_of(project_id));
create policy najm_drafts_ins on najm_drafts for insert with check ((najm_owns(project_id) or najm_member_edits(project_id)) and created_by = auth.uid());
create policy najm_drafts_upd on najm_drafts for update using (najm_owns(project_id) or najm_member_edits(project_id)) with check ((najm_owns(project_id) or najm_member_edits(project_id)) and created_by = auth.uid());
create policy najm_drafts_del on najm_drafts for delete using (najm_owns(project_id) or najm_member_edits(project_id));

-- Apply: the draft becomes the live site, is recorded in version history, and is removed. Owner or member.
create or replace function najm_draft_apply(p_project uuid, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); p najm_projects; d najm_drafts;
begin
  if uid is null or not (najm_owns(p_project) or najm_member_edits(p_project)) then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  select * into p from najm_projects where id = p_project for update;
  select * into d from najm_drafts where project_id = p_project for update;
  if d.project_id is null then return jsonb_build_object('ok', false, 'error', 'NO_DRAFT'); end if;
  if p.building_since is not null and p.building_since > now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'error', 'BUSY'); end if;
  if not coalesce(p_force, false) and d.base_at is not null and p.updated_at > d.base_at + interval '1 second' then
    return jsonb_build_object('ok', false, 'error', 'STALE', 'live_at', p.updated_at);
  end if;
  if p.html is not null and not exists (select 1 from najm_versions where project_id = p_project) then
    insert into najm_versions (project_id, owner, html, label, kind) values (p_project, uid, p.html, 'النسخة السابقة', 'base');
  end if;
  update najm_projects set html = d.html, updated_at = now() where id = p_project;
  insert into najm_versions (project_id, owner, html, label, kind)
    values (p_project, uid, d.html, left('اعتماد مسودة: ' || coalesce(nullif(trim(d.prompt), ''), 'تعديل'), 160), 'draft');
  delete from najm_drafts where project_id = p_project;
  delete from najm_versions where id in (select id from najm_versions where project_id = p_project order by created_at desc offset 60);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function najm_draft_apply(uuid, boolean) from public, anon;
grant execute on function najm_draft_apply(uuid, boolean) to authenticated;

------------------------------------------------------------------------------------------------
-- 2. Customer accounts for published sites
------------------------------------------------------------------------------------------------
-- International digits without "+", the same rules as lib/otp.ts normPhone (Egyptian 01xxxxxxxxx gets 2 in front).
create or replace function najm_norm_phone(p text)
returns text language plpgsql immutable set search_path to 'public' as $$
declare d text;
begin
  if p is null then return null; end if;
  d := translate(p, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  d := regexp_replace(d, '[^0-9+]', '', 'g');
  if left(d, 1) = '+' then d := substr(d, 2);
  elsif left(d, 2) = '00' then d := substr(d, 3);
  elsif d ~ '^01[0-9]{9}$' then d := '2' || d;
  end if;
  d := regexp_replace(d, '[^0-9]', '', 'g');
  if d ~ '^[1-9][0-9]{7,14}$' then return d; end if;
  return null;
end $$;

-- The owner's switch (one row per site).
create table if not exists najm_site_accounts (
  project_id uuid primary key references najm_projects(id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table najm_site_accounts enable row level security;
drop policy if exists najm_site_accounts_sel on najm_site_accounts;
create policy najm_site_accounts_sel on najm_site_accounts for select using (najm_owns(project_id) or najm_member_of(project_id));

create or replace function najm_site_accounts_set(p_project uuid, p_on boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  insert into najm_site_accounts (project_id, enabled, updated_at) values (p_project, coalesce(p_on, false), now())
    on conflict (project_id) do update set enabled = excluded.enabled, updated_at = now();
  return coalesce(p_on, false);
end $$;
revoke all on function najm_site_accounts_set(uuid, boolean) from public, anon;
grant execute on function najm_site_accounts_set(uuid, boolean) to authenticated;

-- Public: are customer accounts on for this published site? (on, published, and the owner's plan is paid)
create or replace function najm_site_accounts_enabled(p_slug text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists(select 1 from najm_projects p join najm_site_accounts a on a.project_id = p.id join najm_profiles f on f.id = p.owner
    where p.slug = lower(p_slug) and p.published and p.archived_at is null and p.kind <> 'system' and a.enabled
      and (f.is_admin or najm_effective_plan(f.plan, f.plan_expires_at) <> 'free'))
$$;

-- Public: the site's name and whether accounts are on (for the "My orders" page header).
create or replace function najm_site_account_site(p_slug text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('enabled', najm_site_accounts_enabled(p_slug), 'name', p.name)
  from najm_projects p where p.slug = lower(p_slug) and p.published and p.archived_at is null limit 1
$$;

create table if not exists najm_site_customers (
  id bigint generated always as identity primary key,
  project_id uuid not null references najm_projects(id) on delete cascade,
  phone text,
  email text,
  name text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  check (phone is not null or email is not null)
);
create unique index if not exists najm_site_customers_phone on najm_site_customers (project_id, phone) where phone is not null;
create unique index if not exists najm_site_customers_email on najm_site_customers (project_id, email) where email is not null;
alter table najm_site_customers enable row level security;
drop policy if exists najm_site_customers_owner on najm_site_customers;
create policy najm_site_customers_owner on najm_site_customers for select using (najm_owns(project_id));

-- One-time codes. Only the server reaches this table (secret-guarded functions); no policy exposes it.
create table if not exists najm_site_otp (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references najm_projects(id) on delete cascade,
  channel text not null check (channel in ('wa', 'email')),
  target text not null,
  code_hash text not null,
  attempts int not null default 0,
  status text not null default 'pending' check (status in ('pending', 'used', 'locked', 'failed')),
  ip text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table najm_site_otp enable row level security;
create index if not exists najm_site_otp_target on najm_site_otp (project_id, target, created_at desc);
create index if not exists najm_site_otp_ip on najm_site_otp (ip, created_at desc);
create index if not exists najm_site_otp_project on najm_site_otp (project_id, created_at desc);

-- Start: checks the site, applies the rate limits and stores the hashed code. The server sends it.
create or replace function najm_site_otp_start(p_secret text, p_slug text, p_channel text, p_target text, p_code_hash text, p_ip text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p najm_projects; n int; rid uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_channel not in ('wa', 'email') or coalesce(p_target, '') = '' or coalesce(p_code_hash, '') = '' then return jsonb_build_object('error', 'bad'); end if;
  if not najm_site_accounts_enabled(p_slug) then return jsonb_build_object('error', 'off'); end if;
  select * into p from najm_projects where slug = lower(p_slug) and published limit 1;
  select count(*) into n from najm_site_otp where project_id = p.id and target = p_target and created_at > now() - interval '45 seconds';
  if n > 0 then return jsonb_build_object('error', 'wait'); end if;
  select count(*) into n from najm_site_otp where project_id = p.id and target = p_target and created_at > now() - interval '1 hour';
  if n >= 5 then return jsonb_build_object('error', 'rate'); end if;
  select count(*) into n from najm_site_otp where ip = p_ip and created_at > now() - interval '1 hour';
  if n >= 12 then return jsonb_build_object('error', 'rate'); end if;
  select count(*) into n from najm_site_otp where project_id = p.id and created_at > now() - interval '1 hour';
  if n >= 300 then return jsonb_build_object('error', 'rate'); end if;
  insert into najm_site_otp (project_id, channel, target, code_hash, ip) values (p.id, p_channel, p_target, p_code_hash, left(p_ip, 80)) returning id into rid;
  return jsonb_build_object('id', rid, 'name', p.name);
end $$;

-- The code could not be sent: the row can never be used.
create or replace function najm_site_otp_fail(p_secret text, p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_site_otp set status = 'failed' where id = p_id and status = 'pending';
end $$;

-- Verify: 5 tries, 10 minutes. On success the customer account of this site is found or created.
create or replace function najm_site_otp_verify(p_secret text, p_slug text, p_id uuid, p_code_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r najm_site_otp; pid uuid; c najm_site_customers; fresh boolean := false;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  select id into pid from najm_projects where slug = lower(p_slug) and published limit 1;
  select * into r from najm_site_otp where id = p_id and project_id = pid for update;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if r.status <> 'pending' then return jsonb_build_object('ok', false, 'error', case when r.status = 'locked' then 'locked' else 'none' end); end if;
  if r.expires_at < now() then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  if r.attempts >= 5 then update najm_site_otp set status = 'locked' where id = r.id; return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if r.code_hash <> p_code_hash then
    update najm_site_otp set attempts = attempts + 1, status = case when attempts + 1 >= 5 then 'locked' else status end where id = r.id;
    return jsonb_build_object('ok', false, 'error', case when r.attempts + 1 >= 5 then 'locked' else 'wrong' end, 'left', 4 - r.attempts);
  end if;
  update najm_site_otp set status = 'used' where id = r.id;
  if r.channel = 'wa' then select * into c from najm_site_customers where project_id = pid and phone = r.target;
  else select * into c from najm_site_customers where project_id = pid and email = r.target; end if;
  if c.id is null then
    if r.channel = 'wa' then insert into najm_site_customers (project_id, phone) values (pid, r.target) returning * into c;
    else insert into najm_site_customers (project_id, email) values (pid, r.target) returning * into c; end if;
    fresh := true;
  else
    update najm_site_customers set last_seen_at = now() where id = c.id;
  end if;
  return jsonb_build_object('ok', true, 'new', fresh, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;

-- Who is signed in (the server has already checked the signed cookie). Null when the account or the switch is gone.
create or replace function najm_site_customer_get(p_secret text, p_slug text, p_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c najm_site_customers;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return null; end if;
  select cu.* into c from najm_site_customers cu join najm_projects p on p.id = cu.project_id where cu.id = p_id and p.slug = lower(p_slug) and p.published;
  if c.id is null then return null; end if;
  if c.last_seen_at < now() - interval '1 hour' then update najm_site_customers set last_seen_at = now() where id = c.id; end if;
  return jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name);
end $$;

create or replace function najm_site_customer_name(p_secret text, p_slug text, p_id bigint, p_name text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_site_customers cu set name = nullif(left(trim(p_name), 80), '')
    from najm_projects p where p.id = cu.project_id and cu.id = p_id and p.slug = lower(p_slug);
  return found;
end $$;

-- "My orders": the site's orders and bookings that carry this customer's verified phone or email,
-- and the online payments made with that phone.
create or replace function najm_site_customer_orders(p_secret text, p_slug text, p_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c najm_site_customers; ev jsonb; pay jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return null; end if;
  select cu.* into c from najm_site_customers cu join najm_projects p on p.id = cu.project_id where cu.id = p_id and p.slug = lower(p_slug) and p.published;
  if c.id is null then return null; end if;
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into ev from (
    select jsonb_build_object('id', e.id, 'type', e.type, 'status', e.status, 'total', e.total, 'created_at', e.created_at, 'data', e.data - '_account') x
    from najm_events e
    where e.project_id = c.project_id and e.type in ('order', 'booking') and jsonb_typeof(e.data) = 'object'
      and (
        (c.phone is not null and c.phone in (
          najm_norm_phone(e.data->>'phone'), najm_norm_phone(e.data->>'tel'), najm_norm_phone(e.data->>'mobile'),
          najm_norm_phone(e.data->>'whatsapp'), najm_norm_phone(e.data->>'phone_number'), najm_norm_phone(e.data->>'customer_phone'),
          najm_norm_phone(e.data#>>'{customer,phone}'), najm_norm_phone(e.data#>>'{_account,phone}')))
        or (c.email is not null and c.email in (
          lower(trim(e.data->>'email')), lower(trim(e.data#>>'{customer,email}')), lower(trim(e.data#>>'{_account,email}'))))
      )
    order by e.id desc limit 50
  ) s;
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into pay from (
    select jsonb_build_object('ref', o.ref, 'status', o.status, 'total', o.total, 'currency', o.currency, 'items', o.items, 'created_at', o.created_at, 'paid_at', o.paid_at) x
    from najm_pay_orders o
    where o.project_id = c.project_id and c.phone is not null and najm_norm_phone(o.customer->>'phone') = c.phone
    order by o.id desc limit 50
  ) s;
  return jsonb_build_object('events', ev, 'payments', pay);
end $$;
