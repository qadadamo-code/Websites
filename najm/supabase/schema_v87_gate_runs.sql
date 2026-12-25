-- v87 (20 Dec 2026): evidence of the quality gate for every finished build or edit, from the build chat, WhatsApp
-- and Claude (MCP). One row per run: which engine served it, the gate's decision, the ids of the problems found,
-- the craft guide version and the model. No request text and no page content is stored. Additive only.

create table if not exists public.najm_gate_runs (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  channel text not null check (channel in ('web', 'wa', 'mcp')),
  engine text not null check (engine in ('FAST', 'COMMERCE', 'FULL_STACK')),
  target text not null check (target in ('FAST', 'COMMERCE', 'FULL_STACK')),
  kind text not null default '',
  is_edit boolean not null default false,
  verdict text not null check (verdict in ('save', 'draft', 'reject', 'no_change')),
  critical text[] not null default '{}',
  fresh text[] not null default '{}',
  needs int not null default 0,
  patches int not null default 0,
  missed int not null default 0,
  craft text not null default '',
  model text not null default '',
  ms int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists najm_gate_runs_project on public.najm_gate_runs(project_id, created_at desc);
create index if not exists najm_gate_runs_created on public.najm_gate_runs(created_at desc);
alter table public.najm_gate_runs enable row level security;
revoke all on public.najm_gate_runs from anon, authenticated;

create or replace function public.najm_gate_log(p_secret text, p_project uuid, p_e jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare ids text[]; fr text[];
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select coalesce(array_agg(left(x, 40)), '{}') into ids from (select jsonb_array_elements_text(coalesce(p_e->'critical', '[]'::jsonb)) x limit 30) q;
  select coalesce(array_agg(left(x, 40)), '{}') into fr from (select jsonb_array_elements_text(coalesce(p_e->'fresh', '[]'::jsonb)) x limit 30) q;
  insert into najm_gate_runs(project_id, channel, engine, target, kind, is_edit, verdict, critical, fresh, needs, patches, missed, craft, model, ms)
  values (p_project, p_e->>'channel', p_e->>'engine', p_e->>'target', left(coalesce(p_e->>'kind', ''), 30), coalesce((p_e->>'edit')::boolean, false), p_e->>'verdict',
    ids, fr, greatest(0, coalesce((p_e->>'needs')::int, 0)), greatest(0, coalesce((p_e->>'patches')::int, 0)), greatest(0, coalesce((p_e->>'missed')::int, 0)),
    left(coalesce(p_e->>'craft', ''), 30), left(coalesce(p_e->>'model', ''), 80), greatest(0, least(coalesce((p_e->>'ms')::int, 0), 3600000)));
  if random() < 0.02 then delete from najm_gate_runs where created_at < now() - interval '180 days'; end if;
  return true;
end $$;
revoke all on function public.najm_gate_log(text, uuid, jsonb) from public, authenticated;
grant execute on function public.najm_gate_log(text, uuid, jsonb) to anon;

-- Totals for Najm's admins: decisions per channel, engine and craft version, and the most frequent problems.
create or replace function public.najm_admin_gate_stats(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 180)); since timestamptz := now() - make_interval(days => d);
begin
  if not najm_admin_can(array['finance', 'support']) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'days', d,
    'total', (select count(*) from najm_gate_runs where created_at >= since),
    'by_verdict', (select coalesce(jsonb_object_agg(verdict, n), '{}'::jsonb) from (select verdict, count(*) n from najm_gate_runs where created_at >= since group by verdict) q),
    'by_channel', (select coalesce(jsonb_agg(jsonb_build_object('channel', channel, 'runs', n, 'saved', s, 'missed', m)), '[]'::jsonb) from (
      select channel, count(*) n, count(*) filter (where verdict = 'save') s, count(*) filter (where missed > 0) m from najm_gate_runs where created_at >= since group by channel) q),
    'by_engine', (select coalesce(jsonb_agg(jsonb_build_object('engine', engine, 'target', target, 'runs', n)), '[]'::jsonb) from (
      select engine, target, count(*) n from najm_gate_runs where created_at >= since group by engine, target) q),
    'by_craft', (select coalesce(jsonb_agg(jsonb_build_object('craft', craft, 'runs', n, 'with_problems', p, 'needs_avg', a)), '[]'::jsonb) from (
      select craft, count(*) n, count(*) filter (where cardinality(fresh) > 0) p, round(avg(needs)::numeric, 1) a from najm_gate_runs where created_at >= since group by craft) q),
    'problems', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'runs', n) order by n desc), '[]'::jsonb) from (
      select unnest(fresh) id, count(*) n from najm_gate_runs where created_at >= since group by 1 order by 2 desc limit 15) q));
end $$;
revoke all on function public.najm_admin_gate_stats(int) from public, anon;
grant execute on function public.najm_admin_gate_stats(int) to authenticated;
