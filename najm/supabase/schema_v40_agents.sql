-- v40 (11 Dec 2026): AI agents per project. Each agent has a role, instructions, a schedule (daily, weekly or by
-- hand), a monthly star budget and an activity log. An agent only reads the project's data and writes a summary; any
-- step that reaches a customer or changes data waits as a task for a person to approve. Paused agents do not run.

create table if not exists public.najm_agents (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  name text not null,
  role text not null default 'custom' check (role in ('insights', 'reviews', 'orders', 'content', 'custom')),
  instructions text not null default '',
  cadence text not null default 'weekly' check (cadence in ('daily', 'weekly', 'manual')),
  weekday smallint not null default 0 check (weekday between 0 and 6),
  budget_month integer not null default 1000 check (budget_month between 0 and 20000),
  enabled boolean not null default true,
  last_run_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists najm_agents_project on public.najm_agents(project_id);
alter table public.najm_agents enable row level security;

create table if not exists public.najm_agent_runs (
  id bigint generated always as identity primary key,
  agent_id bigint not null references public.najm_agents(id) on delete cascade,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  at timestamptz not null default now(),
  trigger text not null default 'schedule' check (trigger in ('schedule', 'manual')),
  status text not null check (status in ('ok', 'skipped', 'error')),
  stars integer not null default 0,
  summary text not null default '',
  actor uuid
);
create index if not exists najm_agent_runs_agent on public.najm_agent_runs(agent_id, at desc);
alter table public.najm_agent_runs enable row level security;

create table if not exists public.najm_agent_tasks (
  id bigint generated always as identity primary key,
  agent_id bigint not null references public.najm_agents(id) on delete cascade,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  run_id bigint references public.najm_agent_runs(id) on delete set null,
  kind text not null check (kind in ('note', 'email', 'record')),
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'done', 'failed')),
  result text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
create index if not exists najm_agent_tasks_project on public.najm_agent_tasks(project_id, status, id desc);
alter table public.najm_agent_tasks enable row level security;

-- Owner and editors read; every change goes through the functions below.
drop policy if exists najm_agents_read on public.najm_agents;
create policy najm_agents_read on public.najm_agents for select to authenticated using (
  exists (select 1 from najm_projects p where p.id = project_id and p.owner = (select auth.uid())) or najm_member_edits(project_id));
drop policy if exists najm_agent_runs_read on public.najm_agent_runs;
create policy najm_agent_runs_read on public.najm_agent_runs for select to authenticated using (
  exists (select 1 from najm_projects p where p.id = project_id and p.owner = (select auth.uid())) or najm_member_edits(project_id));
drop policy if exists najm_agent_tasks_read on public.najm_agent_tasks;
create policy najm_agent_tasks_read on public.najm_agent_tasks for select to authenticated using (
  exists (select 1 from najm_projects p where p.id = project_id and p.owner = (select auth.uid())) or najm_member_edits(project_id));

create or replace function public.najm_agent_can(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from najm_projects where id = p_project and owner = auth.uid()) or najm_member_edits(p_project)
$$;

create or replace function public.najm_agent_spent(p_agent bigint) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(stars), 0)::int from najm_agent_runs where agent_id = p_agent and at >= najm_month_start()
$$;
grant execute on function public.najm_agent_spent(bigint) to authenticated;

-- Create or update an agent (paid plan for the project owner, at most 5 agents per project).
create or replace function public.najm_agent_save(p_project uuid, p_id bigint, p_name text, p_role text, p_instructions text, p_cadence text, p_weekday int, p_budget int, p_enabled boolean)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint := p_id; pf najm_profiles;
begin
  if not najm_agent_can(p_project) then raise exception 'FORBIDDEN'; end if;
  select f.* into pf from najm_profiles f join najm_projects p on p.owner = f.id where p.id = p_project;
  if not (coalesce(pf.is_admin, false) or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'NAME'; end if;
  if v is null then
    if (select count(*) from najm_agents where project_id = p_project) >= 5 then raise exception 'LIMIT'; end if;
    insert into najm_agents(project_id, name, role, instructions, cadence, weekday, budget_month, enabled)
    values (p_project, left(btrim(p_name), 60), p_role, left(coalesce(p_instructions, ''), 2000), p_cadence, coalesce(p_weekday, 0), coalesce(p_budget, 1000), coalesce(p_enabled, true))
    returning id into v;
  else
    update najm_agents set name = left(btrim(p_name), 60), role = p_role, instructions = left(coalesce(p_instructions, ''), 2000), cadence = p_cadence,
      weekday = coalesce(p_weekday, weekday), budget_month = coalesce(p_budget, budget_month), enabled = coalesce(p_enabled, enabled)
    where id = v and project_id = p_project;
    if not found then raise exception 'NOT_FOUND'; end if;
  end if;
  return v;
end $$;
revoke all on function public.najm_agent_save(uuid, bigint, text, text, text, text, int, int, boolean) from public, anon;
grant execute on function public.najm_agent_save(uuid, bigint, text, text, text, text, int, int, boolean) to authenticated;

create or replace function public.najm_agent_remove(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from najm_agents where id = p_id;
  if pid is null or not najm_agent_can(pid) then return false; end if;
  delete from najm_agents where id = p_id;
  return true;
end $$;
revoke all on function public.najm_agent_remove(bigint) from public, anon;
grant execute on function public.najm_agent_remove(bigint) to authenticated;

-- What an agent may read: the project's name, recent site events (orders, bookings, reviews, messages, payments),
-- open tasks and how many rows each data collection holds. Secret-gated (server only).
create or replace function public.najm_agent_context(p_secret text, p_agent bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a najm_agents; days int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into a from najm_agents where id = p_agent;
  if a.id is null then return null; end if;
  days := case a.cadence when 'daily' then 1 else 7 end;
  return jsonb_build_object(
    'agent', jsonb_build_object('id', a.id, 'name', a.name, 'role', a.role, 'instructions', a.instructions, 'cadence', a.cadence, 'budget', a.budget_month, 'spent', najm_agent_spent(a.id)),
    'project', (select jsonb_build_object('id', p.id, 'name', p.name, 'slug', p.slug, 'owner', p.owner, 'published', p.published) from najm_projects p where p.id = a.project_id),
    'days', days,
    'events', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'at', created_at, 'status', status, 'total', total, 'data', data) order by id desc)
      from (select * from najm_events where project_id = a.project_id and type in ('order', 'booking', 'review', 'contact', 'payment') and created_at > now() - make_interval(days => days) order by id desc limit 80) e), '[]'::jsonb),
    'counts', coalesce((select jsonb_object_agg(type, n) from (select type, count(*) n from najm_events where project_id = a.project_id and created_at > now() - make_interval(days => days) group by type) c), '{}'::jsonb),
    'collections', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'label', c.label, 'rows', (select count(*) from najm_records r where r.project_id = c.project_id and r.collection = c.name)))
      from najm_collections c where c.project_id = a.project_id and c.name not like 'my\_%'), '[]'::jsonb),
    'open_tasks', (select count(*) from najm_agent_tasks where agent_id = a.id and status = 'pending'));
end $$;
revoke all on function public.najm_agent_context(text, bigint) from public;
grant execute on function public.najm_agent_context(text, bigint) to anon, authenticated;

-- Agents due tonight: enabled, scheduled for today, not run in the last 20 hours, owner on a paid plan with stars.
create or replace function public.najm_cron_agents(p_secret text) returns table(id bigint, project_id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return query select a.id, a.project_id from najm_agents a join najm_projects p on p.id = a.project_id join najm_profiles f on f.id = p.owner
    where a.enabled and p.archived_at is null and (a.cadence = 'daily' or (a.cadence = 'weekly' and a.weekday = extract(dow from now() at time zone 'Africa/Cairo')))
      and (a.last_run_at is null or a.last_run_at < now() - interval '20 hours')
      and f.credits > 0 and (coalesce(f.is_admin, false) or (f.plan <> 'free' and f.plan_expires_at > now()))
      and najm_agent_spent(a.id) < a.budget_month
    order by a.id limit 50;
end $$;
revoke all on function public.najm_cron_agents(text) from public;
grant execute on function public.najm_cron_agents(text) to anon, authenticated;

-- Before a run: is there budget and balance for p_cost stars? Returns 'ok', 'paused', 'budget' or 'balance'.
create or replace function public.najm_agent_check(p_secret text, p_agent bigint, p_cost int) returns text
language plpgsql stable security definer set search_path = public as $$
declare a najm_agents; bal int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into a from najm_agents where id = p_agent;
  if a.id is null or not a.enabled then return 'paused'; end if;
  if najm_agent_spent(a.id) + p_cost > a.budget_month then return 'budget'; end if;
  select f.credits into bal from najm_profiles f join najm_projects p on p.owner = f.id where p.id = a.project_id;
  if coalesce(bal, 0) < p_cost then return 'balance'; end if;
  return 'ok';
end $$;
revoke all on function public.najm_agent_check(text, bigint, int) from public;
grant execute on function public.najm_agent_check(text, bigint, int) to anon, authenticated;

-- After a run: log it, charge the owner, store up to 5 tasks and tell the owner when something waits for approval.
create or replace function public.najm_agent_finish(p_secret text, p_agent bigint, p_status text, p_stars int, p_summary text, p_tasks jsonb, p_trigger text, p_actor uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare a najm_agents; own uuid; pname text; rid bigint; t jsonb; n int := 0; cost int := greatest(0, least(coalesce(p_stars, 0), 3000));
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into a from najm_agents where id = p_agent;
  if a.id is null then return null; end if;
  select owner, name into own, pname from najm_projects where id = a.project_id;
  if p_status <> 'ok' then cost := 0; end if;
  insert into najm_agent_runs(agent_id, project_id, trigger, status, stars, summary, actor)
  values (a.id, a.project_id, coalesce(p_trigger, 'schedule'), p_status, cost, left(coalesce(p_summary, ''), 4000), p_actor) returning id into rid;
  update najm_agents set last_run_at = now() where id = a.id;
  if cost > 0 then
    update najm_profiles set credits = greatest(credits - cost, 0) where id = own;
    insert into najm_credit_log(user_id, delta, reason, actor) values (own, -cost, 'agent ' || a.id || ' ' || a.project_id, p_actor);
  end if;
  for t in select * from jsonb_array_elements(coalesce(p_tasks, '[]'::jsonb)) loop
    exit when n >= 5;
    if t->>'kind' in ('note', 'email', 'record') and length(coalesce(t->>'title', '')) > 1 then
      insert into najm_agent_tasks(agent_id, project_id, run_id, kind, title, payload) values (a.id, a.project_id, rid, t->>'kind', left(t->>'title', 160), coalesce(t->'payload', '{}'::jsonb));
      n := n + 1;
    end if;
  end loop;
  -- prune old history
  delete from najm_agent_runs where agent_id = a.id and id not in (select id from najm_agent_runs where agent_id = a.id order by id desc limit 200);
  if p_status = 'ok' and (p_trigger = 'schedule' or n > 0) then
    perform najm_notify(own, 'agent', left('تقرير ' || a.name || ' · ' || coalesce(pname, ''), 120),
      left(coalesce(p_summary, '') , 160) || case when n > 0 then ' (' || n || ' بانتظار موافقتك)' else '' end, '/p/' || a.project_id || '?tab=agents');
  end if;
  return rid;
end $$;
revoke all on function public.najm_agent_finish(text, bigint, text, int, text, jsonb, text, uuid) from public;
grant execute on function public.najm_agent_finish(text, bigint, text, int, text, jsonb, text, uuid) to anon, authenticated;

-- A person approves or rejects a task. Approval only marks it; the server then carries it out and records the result.
create or replace function public.najm_agent_decide(p_task bigint, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t najm_agent_tasks;
begin
  select * into t from najm_agent_tasks where id = p_task for update;
  if t.id is null or not najm_agent_can(t.project_id) then raise exception 'NOT_FOUND'; end if;
  if t.status <> 'pending' then raise exception 'DECIDED'; end if;
  update najm_agent_tasks set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now(), decided_by = auth.uid() where id = p_task;
  return jsonb_build_object('id', t.id, 'kind', t.kind, 'project_id', t.project_id, 'payload', t.payload, 'title', t.title);
end $$;
revoke all on function public.najm_agent_decide(bigint, boolean) from public, anon;
grant execute on function public.najm_agent_decide(bigint, boolean) to authenticated;

-- An email task may go only to an address that already wrote to or ordered from this site.
create or replace function public.najm_agent_task_done(p_secret text, p_task bigint, p_ok boolean, p_result text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_agent_tasks set status = case when p_ok then 'done' else 'failed' end, result = left(coalesce(p_result, ''), 300) where id = p_task and status = 'approved';
  return found;
end $$;
revoke all on function public.najm_agent_task_done(text, bigint, boolean, text) from public;
grant execute on function public.najm_agent_task_done(text, bigint, boolean, text) to anon, authenticated;

create or replace function public.najm_agent_known_email(p_secret text, p_project uuid, p_email text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return exists (select 1 from najm_events where project_id = p_project and lower(data->>'email') = lower(btrim(p_email)) and created_at > now() - interval '180 days');
end $$;
revoke all on function public.najm_agent_known_email(text, uuid, text) from public;
grant execute on function public.najm_agent_known_email(text, uuid, text) to anon, authenticated;
