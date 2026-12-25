-- NAJM v75 (12 Dec 2026): housekeeping. Short-lived platform records (rate counters, used sign-in codes, build
-- progress buffers, read notifications, run logs) are deleted after a set number of days, every night, in small
-- batches. The admin console shows each rule, what it deleted last, and lets the owner change the days or run it now.
-- Business records (orders, payments, star history, the admin log) are never part of it, and site data the owner
-- keeps under their own retention choice (v58: messages, visits, click maps) is left to that choice.

create table if not exists public.najm_housekeeping (
  key text primary key,
  label text not null,
  days integer not null check (days between 1 and 3650),
  min_days integer not null default 1,
  enabled boolean not null default true,
  last_deleted integer not null default 0,
  last_run timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.najm_housekeeping enable row level security;

insert into public.najm_housekeeping(key, label, days, min_days) values
  ('rate', 'عدّادات حدود الطلبات', 2, 1),
  ('site_otp', 'رموز دخول عملاء المواقع المنتهية', 7, 1),
  ('wa_otp', 'رموز واتساب المنتهية', 7, 1),
  ('build_live', 'مخزن تقدّم البناء المؤقت', 2, 1),
  ('notifications_read', 'التنبيهات المقروءة', 90, 30),
  ('alerts_resolved', 'تنبيهات الموارد المحلولة', 90, 30),
  ('flow_runs', 'سجل تشغيل الأتمتة', 180, 30),
  ('mcp_log', 'سجل موصل نجم (MCP)', 180, 30),
  ('mail_log', 'سجل الرسائل البريدية', 180, 30),
  ('wa_log', 'سجل رسائل واتساب', 180, 30),
  ('push_tokens', 'رموز إشعارات أجهزة لم تظهر', 120, 60)
on conflict (key) do nothing;

-- Deletes old rows for one rule, at most p_max rows, and returns how many went.
create or replace function public.najm_housekeep_one(p_key text, p_days integer, p_max integer) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; cut timestamptz := now() - make_interval(days => greatest(p_days, 1));
begin
  if p_key = 'rate' and to_regclass('public.najm_rate') is not null then
    delete from najm_rate where ctid in (select ctid from najm_rate where at < cut limit p_max);
  elsif p_key = 'site_otp' and to_regclass('public.najm_site_otp') is not null then
    delete from najm_site_otp where ctid in (select ctid from najm_site_otp where created_at < cut and expires_at < now() limit p_max);
  elsif p_key = 'wa_otp' and to_regclass('public.najm_wa_otp') is not null then
    delete from najm_wa_otp where ctid in (select ctid from najm_wa_otp where created_at < cut and expires_at < now() limit p_max);
  elsif p_key = 'build_live' and to_regclass('public.najm_build_live') is not null then
    delete from najm_build_live where ctid in (select ctid from najm_build_live where updated_at < cut limit p_max);
  elsif p_key = 'notifications_read' and to_regclass('public.najm_notifications') is not null then
    delete from najm_notifications where ctid in (select ctid from najm_notifications where read_at is not null and created_at < cut limit p_max);
  elsif p_key = 'alerts_resolved' and to_regclass('public.najm_alerts') is not null then
    delete from najm_alerts where ctid in (select ctid from najm_alerts where resolved_at is not null and resolved_at < cut limit p_max);
  elsif p_key = 'flow_runs' and to_regclass('public.najm_flow_runs') is not null then
    delete from najm_flow_runs where ctid in (select ctid from najm_flow_runs where at < cut limit p_max);
  elsif p_key = 'mcp_log' and to_regclass('public.najm_mcp_log') is not null then
    delete from najm_mcp_log where ctid in (select ctid from najm_mcp_log where created_at < cut limit p_max);
  elsif p_key = 'mail_log' and to_regclass('public.najm_mail_log') is not null then
    delete from najm_mail_log where ctid in (select ctid from najm_mail_log where sent_at < cut limit p_max);
  elsif p_key = 'wa_log' and to_regclass('public.najm_wa_log') is not null then
    delete from najm_wa_log where ctid in (select ctid from najm_wa_log where created_at < cut limit p_max);
  elsif p_key = 'push_tokens' and to_regclass('public.najm_push_tokens') is not null then
    delete from najm_push_tokens where ctid in (select ctid from najm_push_tokens where coalesce(last_seen, created_at) < cut limit p_max);
  else
    return 0;
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.najm_housekeep_one(text, integer, integer) from public, anon, authenticated;

create or replace function public.najm_housekeep_all() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; n integer; out jsonb := '{}'::jsonb;
begin
  for r in select * from najm_housekeeping where enabled order by key loop
    begin
      n := najm_housekeep_one(r.key, r.days, 20000);
    exception when others then n := -1;
    end;
    update najm_housekeeping set last_deleted = greatest(n, 0), last_run = now() where key = r.key;
    out := out || jsonb_build_object(r.key, n);
  end loop;
  return out;
end $$;
revoke all on function public.najm_housekeep_all() from public, anon, authenticated;

-- Nightly, from the cron (secret-gated); runs at most once every 20 hours.
create or replace function public.najm_housekeeping_run(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if exists (select 1 from najm_housekeeping where last_run > now() - interval '20 hours') then return jsonb_build_object('skipped', true); end if;
  return najm_housekeep_all();
end $$;
revoke all on function public.najm_housekeeping_run(text) from public;
grant execute on function public.najm_housekeeping_run(text) to anon, authenticated;

-- Admin: the rules with what each would delete now (owner and support see them; only the owner changes them).
create or replace function public.najm_admin_housekeeping() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'days', days, 'min_days', min_days, 'enabled', enabled,
    'last_deleted', last_deleted, 'last_run', last_run) order by days, key) from najm_housekeeping), '[]'::jsonb);
end $$;
revoke all on function public.najm_admin_housekeeping() from public, anon;
grant execute on function public.najm_admin_housekeeping() to authenticated;

create or replace function public.najm_admin_set_housekeeping(p_key text, p_days integer, p_enabled boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare h najm_housekeeping;
begin
  if najm_admin_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  select * into h from najm_housekeeping where key = p_key;
  if h.key is null then return false; end if;
  if p_days < h.min_days or p_days > 3650 then raise exception 'NAJM_INVALID:days'; end if;
  update najm_housekeeping set days = p_days, enabled = coalesce(p_enabled, true), updated_at = now() where key = p_key;
  insert into najm_admin_log(action, target, detail) values ('housekeeping', p_key, p_days || ' days, ' || case when coalesce(p_enabled, true) then 'on' else 'off' end);
  return true;
end $$;
revoke all on function public.najm_admin_set_housekeeping(text, integer, boolean) from public, anon;
grant execute on function public.najm_admin_set_housekeeping(text, integer, boolean) to authenticated;

create or replace function public.najm_admin_housekeeping_now() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if najm_admin_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  r := najm_housekeep_all();
  insert into najm_admin_log(action, target, detail) values ('housekeeping_run', null, left(r::text, 300));
  return r;
end $$;
revoke all on function public.najm_admin_housekeeping_now() from public, anon;
grant execute on function public.najm_admin_housekeeping_now() to authenticated;
