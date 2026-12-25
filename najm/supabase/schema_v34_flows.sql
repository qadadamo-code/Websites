-- v34 (11 Dec 2026): NAJM Workflows. A flow = one trigger (a site event, a data change, a daily time, or an
-- incoming webhook), optional conditions on the event's fields, and a list of actions run in order. Each run is
-- logged with the result of every step; a run key makes the same event run a flow only once.

create table if not exists public.najm_flows (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  name text not null default '',
  enabled boolean not null default true,
  trigger jsonb not null default '{}'::jsonb,
  conditions jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  hook_token text unique default encode(extensions.gen_random_bytes(18), 'hex'),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists najm_flows_p on public.najm_flows(project_id);
alter table public.najm_flows enable row level security;
drop policy if exists najm_flows_sel on public.najm_flows;
create policy najm_flows_sel on public.najm_flows for select using (najm_owns(project_id) or najm_member_edits(project_id) or najm_is_admin());
drop policy if exists najm_flows_write on public.najm_flows;
create policy najm_flows_write on public.najm_flows for all using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));
create or replace function public.najm_flows_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and (new.trigger is distinct from old.trigger or new.conditions is distinct from old.conditions or new.actions is distinct from old.actions) then new.version := old.version + 1; end if;
  if (select count(*) from najm_flows where project_id = new.project_id) >= 30 and tg_op = 'INSERT' then raise exception 'too_many_flows'; end if;
  return new;
end $$;
drop trigger if exists najm_flows_touch_t on public.najm_flows;
create trigger najm_flows_touch_t before insert or update on public.najm_flows for each row execute function najm_flows_touch();

create table if not exists public.najm_flow_runs (
  id bigint generated always as identity primary key,
  flow_id bigint not null references public.najm_flows(id) on delete cascade,
  project_id uuid not null,
  run_key text,
  test boolean not null default false,
  status text not null,
  input jsonb,
  steps jsonb not null default '[]'::jsonb,
  ms int,
  at timestamptz not null default now(),
  unique (flow_id, run_key)
);
create index if not exists najm_flow_runs_p on public.najm_flow_runs(project_id, id desc);
alter table public.najm_flow_runs enable row level security;
drop policy if exists najm_flow_runs_sel on public.najm_flow_runs;
create policy najm_flow_runs_sel on public.najm_flow_runs for select using (najm_owns(project_id) or najm_member_edits(project_id) or najm_is_admin());
revoke insert, update, delete on public.najm_flow_runs from anon, authenticated;

-- Enabled flows for a site event (by slug for live sites, by project for tests and schedules) with the owner's contacts.
create or replace function public.najm_flow_targets(p_secret text, p_slug text, p_project uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p najm_projects; r jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_project is not null then select * into p from najm_projects where id = p_project;
  else select * into p from najm_projects where slug = lower(p_slug) and published; end if;
  if p.id is null then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'trigger', f.trigger, 'conditions', f.conditions, 'actions', f.actions, 'version', f.version)), '[]'::jsonb) into r
    from najm_flows f where f.project_id = p.id and f.enabled and (p_kind = '*' or f.trigger->>'type' = p_kind);
  return jsonb_build_object('project', jsonb_build_object('id', p.id, 'name', p.name, 'slug', p.slug, 'owner', p.owner),
    'owner_email', (select email from auth.users where id = p.owner), 'owner_phone', (select phone from najm_profiles where id = p.owner), 'flows', r);
end $$;
revoke execute on function public.najm_flow_targets(text, text, uuid, text) from public;
grant execute on function public.najm_flow_targets(text, text, uuid, text) to anon, authenticated;

create or replace function public.najm_flow_by_token(p_secret text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f najm_flows;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into f from najm_flows where hook_token = p_token and enabled and trigger->>'type' = 'webhook';
  if f.id is null then return null; end if;
  return jsonb_build_object('id', f.id, 'project_id', f.project_id);
end $$;
revoke execute on function public.najm_flow_by_token(text, text) from public;
grant execute on function public.najm_flow_by_token(text, text) to anon, authenticated;

-- Start a run once per key; returns the run id, or null when this key already ran (idempotency).
create or replace function public.najm_flow_run_start(p_secret text, p_flow bigint, p_key text, p_test boolean, p_input jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; pid uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select project_id into pid from najm_flows where id = p_flow;
  if pid is null then return null; end if;
  -- at most 500 live runs per project per day
  if not p_test and (select count(*) from najm_flow_runs where project_id = pid and at > now() - interval '1 day' and not test) >= 500 then return null; end if;
  insert into najm_flow_runs(flow_id, project_id, run_key, test, status, input) values (p_flow, pid, nullif(p_key, ''), coalesce(p_test, false), 'running', left(coalesce(p_input, '{}'::jsonb)::text, 6000)::jsonb)
    on conflict (flow_id, run_key) do nothing returning id into v_id;
  delete from najm_flow_runs where project_id = pid and id in (select id from najm_flow_runs where project_id = pid order by id desc offset 300);
  return v_id;
exception when invalid_text_representation then
  insert into najm_flow_runs(flow_id, project_id, run_key, test, status, input) values (p_flow, pid, nullif(p_key, ''), coalesce(p_test, false), 'running', '{}'::jsonb)
    on conflict (flow_id, run_key) do nothing returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.najm_flow_run_start(text, bigint, text, boolean, jsonb) from public;
grant execute on function public.najm_flow_run_start(text, bigint, text, boolean, jsonb) to anon, authenticated;

create or replace function public.najm_flow_run_end(p_secret text, p_run bigint, p_status text, p_steps jsonb, p_ms int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_flow_runs set status = left(p_status, 20), steps = coalesce(p_steps, '[]'::jsonb), ms = p_ms where id = p_run;
end $$;
revoke execute on function public.najm_flow_run_end(text, bigint, text, jsonb, int) from public;
grant execute on function public.najm_flow_run_end(text, bigint, text, jsonb, int) to anon, authenticated;

-- Actions that write inside Najm
create or replace function public.najm_flow_notify(p_secret text, p_project uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  insert into najm_notifications(user_id, kind, title, body, link) select owner, 'flow', left(p_title, 120), left(p_body, 1000), '/p/' || id::text from najm_projects where id = p_project;
end $$;
revoke execute on function public.najm_flow_notify(text, uuid, text, text) from public;
grant execute on function public.najm_flow_notify(text, uuid, text, text) to anon, authenticated;

create or replace function public.najm_flow_add_record(p_secret text, p_project uuid, p_collection text, p_data jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_collection !~ '^[a-z0-9_]{1,40}$' or left(p_collection, 3) = 'my_' then raise exception 'bad collection'; end if;
  if pg_column_size(p_data) > 20000 then raise exception 'too large'; end if;
  perform set_config('najm.actor', 'flow', true);
  insert into najm_records(project_id, collection, data) values (p_project, p_collection, coalesce(p_data, '{}'::jsonb)) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.najm_flow_add_record(text, uuid, text, jsonb) from public;
grant execute on function public.najm_flow_add_record(text, uuid, text, jsonb) to anon, authenticated;

-- Daily flows due at this Cairo hour
create or replace function public.najm_cron_flows(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'project_id', f.project_id)) from najm_flows f join najm_projects p on p.id = f.project_id
    where f.enabled and f.trigger->>'type' = 'schedule' and p.archived_at is null), '[]'::jsonb);
end $$;
revoke execute on function public.najm_cron_flows(text) from public;
grant execute on function public.najm_cron_flows(text) to anon, authenticated;
