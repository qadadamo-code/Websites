-- v69: resource monitoring and automatic alerts for Najm admins.
-- The status check (/api/status, sampled at most every 4 minutes) also runs najm_alert_sweep, which watches:
--   database size, file storage size, open database connections and builds stuck for too long.
-- A breached limit opens one alert (and notifies every admin in Najm once); it closes by itself when the value
-- is back under the limit. Limits are set by the platform owner in the admin console.

create table if not exists public.najm_alert_config (
  id int primary key default 1 check (id = 1),
  db_mb int not null default 500 check (db_mb between 50 and 1000000),
  storage_mb int not null default 1024 check (storage_mb between 50 and 10000000),
  build_min int not null default 20 check (build_min between 5 and 240),
  conn_pct int not null default 80 check (conn_pct between 30 and 100),
  last_run timestamptz
);
insert into public.najm_alert_config(id) values (1) on conflict (id) do nothing;
alter table public.najm_alert_config enable row level security;

create table if not exists public.najm_alerts (
  id bigint generated always as identity primary key,
  key text not null,
  level text not null check (level in ('warn', 'crit')),
  title text not null,
  detail text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists najm_alerts_open on public.najm_alerts(key) where resolved_at is null;
alter table public.najm_alerts enable row level security;
-- no table policies: admins read through najm_admin_resources()

-- Open or refresh one alert; notify admins only when it is new or gets worse.
create or replace function public.najm_alert_raise(p_key text, p_level text, p_title text, p_detail text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a najm_alerts;
begin
  select * into a from najm_alerts where key = p_key and resolved_at is null order by id desc limit 1;
  if a.id is not null then
    update najm_alerts set seen_at = now(), detail = p_detail, level = case when p_level = 'crit' then 'crit' else level end, title = case when p_level = 'crit' then p_title else title end where id = a.id;
    if not (p_level = 'crit' and a.level = 'warn') then return false; end if;
  else
    insert into najm_alerts(key, level, title, detail) values (p_key, p_level, p_title, p_detail);
  end if;
  perform najm_notify(p.id, 'incident', left(p_title, 120), left(coalesce(p_detail, ''), 300), '/admin') from najm_profiles p where p.is_admin;
  return true;
end $$;
revoke all on function public.najm_alert_raise(text, text, text, text) from public, anon, authenticated;

create or replace function public.najm_alert_clear(p_key text)
returns void language sql security definer set search_path = public as $$
  update najm_alerts set resolved_at = now() where key = p_key and resolved_at is null
$$;
revoke all on function public.najm_alert_clear(text) from public, anon, authenticated;

-- Runs the checks (at most once every 4 minutes). Returns how many alerts were opened or raised.
create or replace function public.najm_alert_sweep(p_secret text)
returns int language plpgsql security definer set search_path = public, storage as $$
declare cfg najm_alert_config; db_b bigint; st_b bigint; conns int; maxc int; stuck int; n int := 0; pct numeric;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into cfg from najm_alert_config where id = 1;
  if cfg.last_run is not null and cfg.last_run > now() - interval '4 minutes' then return 0; end if;
  update najm_alert_config set last_run = now() where id = 1;

  db_b := pg_database_size(current_database());
  pct := round(100.0 * db_b / (cfg.db_mb::numeric * 1048576), 0);
  if pct >= 80 then
    if najm_alert_raise('db_size', case when pct >= 95 then 'crit' else 'warn' end, 'قاعدة البيانات وصلت ' || pct || '% من الحد',
      round(db_b / 1048576.0) || ' ميغابايت من ' || cfg.db_mb || '. نظّف البيانات القديمة أو ارفع الحد في الخطة.') then n := n + 1; end if;
  else perform najm_alert_clear('db_size'); end if;

  select coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0) into st_b from storage.objects;
  pct := round(100.0 * st_b / (cfg.storage_mb::numeric * 1048576), 0);
  if pct >= 80 then
    if najm_alert_raise('storage_size', case when pct >= 95 then 'crit' else 'warn' end, 'مساحة الملفات وصلت ' || pct || '% من الحد',
      round(st_b / 1048576.0) || ' ميغابايت من ' || cfg.storage_mb || '.') then n := n + 1; end if;
  else perform najm_alert_clear('storage_size'); end if;

  select count(*) into conns from pg_stat_activity;
  select setting::int into maxc from pg_settings where name = 'max_connections';
  pct := round(100.0 * conns / greatest(maxc, 1), 0);
  if pct >= cfg.conn_pct then
    if najm_alert_raise('connections', case when pct >= 95 then 'crit' else 'warn' end, 'اتصالات قاعدة البيانات مرتفعة: ' || conns || ' من ' || maxc,
      'قد يبطئ ذلك الموقع. تحقق من طابور البناء ومن الأوامر البطيئة.') then n := n + 1; end if;
  else perform najm_alert_clear('connections'); end if;

  select count(*) into stuck from najm_projects where building_since < now() - make_interval(mins => cfg.build_min);
  if stuck > 0 then
    if najm_alert_raise('stuck_builds', case when stuck >= 3 then 'crit' else 'warn' end, stuck || ' بناء عالق أكثر من ' || cfg.build_min || ' دقيقة',
      'تجدها في تبويب التشغيل، ويمكن تحريرها من هناك.') then n := n + 1; end if;
  else perform najm_alert_clear('stuck_builds'); end if;

  delete from najm_alerts where resolved_at < now() - interval '90 days';
  return n;
end $$;
revoke all on function public.najm_alert_sweep(text) from public, anon, authenticated;
grant execute on function public.najm_alert_sweep(text) to anon;

-- Resources and alerts for the admin console.
create or replace function public.najm_admin_resources()
returns jsonb language plpgsql stable security definer set search_path = public, storage as $$
declare cfg najm_alert_config; res jsonb;
begin
  if coalesce(najm_admin_role(), '') not in ('owner', 'support') then raise exception 'FORBIDDEN'; end if;
  select * into cfg from najm_alert_config where id = 1;
  select jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', (select coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0) from storage.objects),
    'storage_files', (select count(*) from storage.objects),
    'conns', (select count(*) from pg_stat_activity),
    'max_conns', (select setting::int from pg_settings where name = 'max_connections'),
    'cache_hit', (select round(100.0 * sum(heap_blks_hit) / nullif(sum(heap_blks_hit) + sum(heap_blks_read), 0), 1) from pg_statio_user_tables),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('name', relname, 'bytes', b, 'rows', r) order by b desc) from (
        select c.relname, pg_total_relation_size(c.oid) b, c.reltuples::bigint r from pg_class c join pg_namespace s on s.oid = c.relnamespace
        where s.nspname = 'public' and c.relkind = 'r' order by 2 desc limit 8) t), '[]'::jsonb),
    'limits', jsonb_build_object('db_mb', cfg.db_mb, 'storage_mb', cfg.storage_mb, 'build_min', cfg.build_min, 'conn_pct', cfg.conn_pct, 'last_run', cfg.last_run),
    'alerts', coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (select id, key, level, title, detail, created_at, seen_at, resolved_at from najm_alerts order by id desc limit 30) a), '[]'::jsonb)
  ) into res;
  return res;
end $$;

create or replace function public.najm_admin_set_alert_limits(p_db_mb int, p_storage_mb int, p_build_min int, p_conn_pct int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(najm_admin_role(), '') <> 'owner' then raise exception 'FORBIDDEN'; end if;
  update najm_alert_config set db_mb = p_db_mb, storage_mb = p_storage_mb, build_min = p_build_min, conn_pct = p_conn_pct, last_run = null where id = 1;
  insert into najm_admin_log(action, target, detail) values ('alert_limits', null, p_db_mb || ' MB db, ' || p_storage_mb || ' MB files, ' || p_build_min || ' min builds, ' || p_conn_pct || '% connections');
end $$;

create or replace function public.najm_admin_resolve_alert(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(najm_admin_role(), '') not in ('owner', 'support') then raise exception 'FORBIDDEN'; end if;
  update najm_alerts set resolved_at = now() where id = p_id and resolved_at is null;
end $$;

revoke all on function public.najm_admin_resources(), public.najm_admin_set_alert_limits(int, int, int, int), public.najm_admin_resolve_alert(bigint) from public, anon;
grant execute on function public.najm_admin_resources(), public.najm_admin_set_alert_limits(int, int, int, int), public.najm_admin_resolve_alert(bigint) to authenticated;
