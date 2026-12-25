-- v88 (20 Dec 2026): results of the real-model benchmark that Najm's admin runs from /admin/bench.
-- One row per run: a fixed brief built with or without the studio craft guide, with its duration, token counts,
-- gate problems, measured page signals and the page itself so the admin can open both versions side by side.
-- Briefs are Najm's own fixed texts, never a customer's. Admins only. Additive.

create table if not exists public.najm_bench_runs (
  id bigint generated always as identity primary key,
  batch text not null check (batch ~ '^[A-Za-z0-9_-]{4,40}$'),
  brief text not null,
  kind text not null,
  variant text not null check (variant in ('craft', 'plain')),
  model text not null,
  outcome text not null default 'ok',
  ms int not null default 0,
  in_tok int not null default 0,
  out_tok int not null default 0,
  html text,
  html_len int not null default 0,
  critical text[] not null default '{}',
  needs int not null default 0,
  signals jsonb not null default '{}'::jsonb,
  craft text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists najm_bench_runs_batch on public.najm_bench_runs(batch, id);
alter table public.najm_bench_runs enable row level security;
revoke all on public.najm_bench_runs from anon;
create policy najm_bench_admin on public.najm_bench_runs for all to authenticated using (najm_is_admin()) with check (najm_is_admin());
