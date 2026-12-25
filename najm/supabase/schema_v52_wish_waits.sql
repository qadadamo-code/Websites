-- v52: store wishlists (which products visitors save most; names only) and automation waits
-- (a step that pauses, then carries on; resumed every 5 minutes by pg_cron calling /api/cron/flows).

-- ── Wishlist counts ───────────────────────────────────────────────────
create table if not exists public.najm_wishes (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  item text not null check (char_length(item) between 1 and 120),
  adds int not null default 0,
  removes int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (project_id, item)
);
alter table public.najm_wishes enable row level security;
drop policy if exists najm_wishes_read on public.najm_wishes;
create policy najm_wishes_read on public.najm_wishes for select to authenticated using (najm_agent_can(project_id));
revoke insert, update, delete on public.najm_wishes from anon, authenticated;

create or replace function public.najm_wish_track(p_slug text, p_item text, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid; it text := left(btrim(coalesce(p_item, '')), 120);
begin
  if it = '' then return false; end if;
  select id into pid from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if pid is null then return false; end if;
  if not exists (select 1 from najm_wishes where project_id = pid and item = it)
     and (select count(*) from najm_wishes where project_id = pid) >= 1000 then return false; end if;
  insert into najm_wishes(project_id, item, adds, removes) values (pid, it, case when p_on then 1 else 0 end, case when p_on then 0 else 1 end)
    on conflict (project_id, item) do update set
      adds = najm_wishes.adds + case when p_on then 1 else 0 end,
      removes = najm_wishes.removes + case when p_on then 0 else 1 end,
      updated_at = now();
  return true;
end $$;
revoke all on function public.najm_wish_track(text, text, boolean) from public;
grant execute on function public.najm_wish_track(text, text, boolean) to anon, authenticated;

-- ── Automation waits ──────────────────────────────────────────────────
create table if not exists public.najm_flow_waits (
  id bigserial primary key,
  flow_id bigint not null references public.najm_flows(id) on delete cascade,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  kind text not null,
  run_key text,
  data jsonb not null default '{}'::jsonb,
  from_index int not null check (from_index between 1 and 8),
  due_at timestamptz not null,
  taken_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists najm_flow_waits_due on public.najm_flow_waits(due_at);
alter table public.najm_flow_waits enable row level security; -- no policies: only the functions below touch it
revoke all on public.najm_flow_waits from anon, authenticated;

create or replace function public.najm_flow_wait_add(p_secret text, p_flow bigint, p_kind text, p_key text, p_data jsonb, p_from int, p_minutes int) returns bigint
language plpgsql security definer set search_path = public as $$
declare pid uuid; v bigint;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select project_id into pid from najm_flows where id = p_flow;
  if pid is null then return null; end if;
  if (select count(*) from najm_flow_waits where project_id = pid) >= 2000 then return null; end if;
  insert into najm_flow_waits(flow_id, project_id, kind, run_key, data, from_index, due_at)
    values (p_flow, pid, left(p_kind, 20), nullif(left(p_key, 300), ''),
      case when pg_column_size(p_data) > 20000 then '{}'::jsonb else coalesce(p_data, '{}'::jsonb) end,
      p_from, now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 1), 10080))))
    returning id into v;
  return v;
end $$;

-- hands out up to 25 due waits; one that was handed out but not finished in 15 minutes is handed out again
create or replace function public.najm_flow_waits_take(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  with due as (
    select id from najm_flow_waits
    where due_at <= now() and (taken_at is null or taken_at < now() - interval '15 minutes')
    order by due_at limit 25 for update skip locked
  ), upd as (
    update najm_flow_waits w set taken_at = now() from due where w.id = due.id
    returning w.id, w.flow_id, w.project_id, w.kind, w.run_key, w.data, w.from_index
  )
  select coalesce(jsonb_agg(to_jsonb(upd)), '[]'::jsonb) into res from upd;
  return res;
end $$;

create or replace function public.najm_flow_wait_done(p_secret text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  delete from najm_flow_waits where id = p_id;
end $$;

revoke all on function public.najm_flow_wait_add(text, bigint, text, text, jsonb, int, int) from public;
revoke all on function public.najm_flow_waits_take(text) from public;
revoke all on function public.najm_flow_wait_done(text, bigint) from public;
grant execute on function public.najm_flow_wait_add(text, bigint, text, text, jsonb, int, int) to anon, authenticated;
grant execute on function public.najm_flow_waits_take(text) to anon, authenticated;
grant execute on function public.najm_flow_wait_done(text, bigint) to anon, authenticated;

-- the scheduler: calls Najm only when something is due, with the secret read inside the database
create or replace function public.najm_flow_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_flow_waits where due_at <= now() and (taken_at is null or taken_at < now() - interval '15 minutes')) then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/flows', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_flow_tick() from public, anon, authenticated;

do $c$
begin
  if exists (select 1 from cron.job where jobname = 'najm-flow-waits') then perform cron.unschedule('najm-flow-waits'); end if;
  perform cron.schedule('najm-flow-waits', '*/5 * * * *', 'select public.najm_flow_tick()');
end $c$;
