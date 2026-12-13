-- NAJM v79 (14 Dec 2026): automation version history. Every saved change to an automation keeps the previous
-- definition (name, trigger, conditions, steps), newest 20 per automation, and the owner or an editor can restore one.

create table if not exists public.najm_flow_versions (
  id bigint generated always as identity primary key,
  flow_id bigint not null references public.najm_flows(id) on delete cascade,
  project_id uuid not null,
  version integer,
  name text,
  trigger jsonb,
  conditions jsonb,
  actions jsonb,
  saved_at timestamptz not null default now(),
  saved_by uuid
);
alter table public.najm_flow_versions enable row level security;
create index if not exists najm_flow_versions_f on public.najm_flow_versions(flow_id, id desc);

create or replace function public.najm_flow_versions_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.name is distinct from new.name or old.trigger is distinct from new.trigger or old.conditions is distinct from new.conditions or old.actions is distinct from new.actions then
    insert into najm_flow_versions(flow_id, project_id, version, name, trigger, conditions, actions, saved_by)
      values (old.id, old.project_id, old.version, old.name, old.trigger, old.conditions, old.actions, auth.uid());
    delete from najm_flow_versions where flow_id = old.id and id < (select id from najm_flow_versions where flow_id = old.id order by id desc offset 19 limit 1);
  end if;
  return new;
end $$;
revoke all on function public.najm_flow_versions_tg() from public, anon, authenticated;
drop trigger if exists najm_flow_versions_t on public.najm_flows;
create trigger najm_flow_versions_t after update on public.najm_flows for each row execute function public.najm_flow_versions_tg();

create or replace function public.najm_flow_can(p_flow bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select f.project_id from najm_flows f join najm_projects p on p.id = f.project_id
  where f.id = p_flow and (p.owner = auth.uid() or najm_member_edits(p.id) or najm_is_admin())
$$;
revoke all on function public.najm_flow_can(bigint) from public, anon, authenticated;

create or replace function public.najm_flow_history(p_flow bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or najm_flow_can(p_flow) is null then raise exception 'NOT_FOUND'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'name', v.name, 'trigger', v.trigger, 'steps', jsonb_array_length(coalesce(v.actions, '[]'::jsonb)),
      'saved_at', v.saved_at, 'by', (select email from auth.users u where u.id = v.saved_by)) order by v.id desc)
    from najm_flow_versions v where v.flow_id = p_flow), '[]'::jsonb);
end $$;

create or replace function public.najm_flow_restore(p_flow bigint, p_version bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare v najm_flow_versions;
begin
  if auth.uid() is null or najm_flow_can(p_flow) is null then raise exception 'NOT_FOUND'; end if;
  select * into v from najm_flow_versions where id = p_version and flow_id = p_flow;
  if v.id is null then raise exception 'NOT_FOUND'; end if;
  update najm_flows set name = v.name, trigger = v.trigger, conditions = v.conditions, actions = v.actions where id = p_flow;
  return true;
end $$;
revoke all on function public.najm_flow_history(bigint), public.najm_flow_restore(bigint, bigint) from public, anon;
grant execute on function public.najm_flow_history(bigint), public.najm_flow_restore(bigint, bigint) to authenticated;
