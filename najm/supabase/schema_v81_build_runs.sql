-- v81 (14 Dec 2026): build success rate and build time for the admin (backlog 188).
-- The build route writes one row when a build or edit ends: how it ended, how long it took, the model and the stars
-- charged. Rows are kept 180 days. Nothing of the owner's request or page is stored. Only the admin reads the totals.

create table if not exists public.najm_build_runs (
  id bigint generated always as identity primary key,
  project_id uuid references public.najm_projects(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('build', 'edit', 'fix')),
  model text not null default '',
  outcome text not null,
  ms integer not null default 0,
  stars integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists najm_build_runs_at on public.najm_build_runs(created_at desc);
alter table public.najm_build_runs enable row level security;
revoke all on public.najm_build_runs from anon, authenticated;

create or replace function public.najm_build_log(p_secret text, p_project uuid, p_user uuid, p_kind text, p_model text, p_outcome text, p_ms int, p_stars int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  insert into najm_build_runs(project_id, user_id, kind, model, outcome, ms, stars)
  values (p_project, p_user, case when p_kind in ('build', 'edit', 'fix') then p_kind else 'edit' end, left(coalesce(p_model, ''), 60),
    left(coalesce(nullif(regexp_replace(coalesce(p_outcome, ''), '[^A-Za-z0-9_]', '', 'g'), ''), 'error'), 30),
    greatest(0, least(coalesce(p_ms, 0), 3600000)), greatest(0, coalesce(p_stars, 0)));
  if random() < 0.02 then delete from najm_build_runs where created_at < now() - interval '180 days'; end if;
  return true;
end $$;
revoke all on function public.najm_build_log(text, uuid, uuid, text, text, text, int, int) from public, authenticated;
grant execute on function public.najm_build_log(text, uuid, uuid, text, text, text, int, int) to anon;

-- Totals for a window: overall, per day (Cairo), per model and per outcome. Durations are medians and 90th percentiles
-- of finished builds only; a build the owner stopped counts neither as success nor as failure.
create or replace function public.najm_admin_build_stats(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 180)); since timestamptz := now() - make_interval(days => d);
begin
  if not najm_admin_can(array['finance', 'support']) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'days', d,
    'total', (select jsonb_build_object('runs', count(*), 'ok', count(*) filter (where outcome = 'ok'), 'stopped', count(*) filter (where outcome = 'stopped'),
        'failed', count(*) filter (where outcome not in ('ok', 'stopped')),
        'p50', coalesce(percentile_cont(0.5) within group (order by ms) filter (where outcome = 'ok'), 0)::int,
        'p90', coalesce(percentile_cont(0.9) within group (order by ms) filter (where outcome = 'ok'), 0)::int,
        'stars', coalesce(sum(stars), 0)) from najm_build_runs where created_at >= since),
    'by_kind', (select coalesce(jsonb_agg(x order by x->>'kind'), '[]'::jsonb) from (select jsonb_build_object('kind', kind, 'runs', count(*), 'ok', count(*) filter (where outcome = 'ok'),
        'failed', count(*) filter (where outcome not in ('ok', 'stopped')), 'p50', coalesce(percentile_cont(0.5) within group (order by ms) filter (where outcome = 'ok'), 0)::int) x
        from najm_build_runs where created_at >= since group by kind) q),
    'by_model', (select coalesce(jsonb_agg(x order by (x->>'runs')::int desc), '[]'::jsonb) from (select jsonb_build_object('model', model, 'runs', count(*), 'ok', count(*) filter (where outcome = 'ok'),
        'failed', count(*) filter (where outcome not in ('ok', 'stopped')), 'p50', coalesce(percentile_cont(0.5) within group (order by ms) filter (where outcome = 'ok'), 0)::int,
        'p90', coalesce(percentile_cont(0.9) within group (order by ms) filter (where outcome = 'ok'), 0)::int) x
        from najm_build_runs where created_at >= since group by model) q),
    'by_outcome', (select coalesce(jsonb_agg(x order by (x->>'n')::int desc), '[]'::jsonb) from (select jsonb_build_object('outcome', outcome, 'n', count(*)) x
        from najm_build_runs where created_at >= since group by outcome) q),
    'by_day', (select coalesce(jsonb_agg(x order by x->>'day'), '[]'::jsonb) from (select jsonb_build_object('day', (created_at at time zone 'Africa/Cairo')::date, 'runs', count(*),
        'ok', count(*) filter (where outcome = 'ok'), 'failed', count(*) filter (where outcome not in ('ok', 'stopped'))) x
        from najm_build_runs where created_at >= since group by (created_at at time zone 'Africa/Cairo')::date) q)
  );
end $$;
revoke all on function public.najm_admin_build_stats(int) from public, anon;
grant execute on function public.najm_admin_build_stats(int) to authenticated;
