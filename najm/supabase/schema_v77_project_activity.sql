-- NAJM v77 (12 Dec 2026): project activity log for the team. Who built, edited, published, renamed, transferred,
-- added or removed a member, or saved a file, in one timeline per project, together with the existing data log.
-- Versions are pruned to the newest 60, so this keeps the record after a version is gone. Kept to the newest 1000
-- entries per project. Readable by the owner, editors and admins only.

create table if not exists public.najm_project_activity (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  actor uuid,
  action text not null,
  detail text,
  at timestamptz not null default now()
);
alter table public.najm_project_activity enable row level security;
create index if not exists najm_project_activity_p on public.najm_project_activity(project_id, at desc);

create or replace function public.najm_activity_add(p_project uuid, p_actor uuid, p_action text, p_detail text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into najm_project_activity(project_id, actor, action, detail) values (p_project, p_actor, p_action, left(p_detail, 200));
  if random() < 0.05 then
    delete from najm_project_activity where project_id = p_project and id < (
      select id from najm_project_activity where project_id = p_project order by id desc offset 999 limit 1);
  end if;
end $$;
revoke all on function public.najm_activity_add(uuid, uuid, text, text) from public, anon, authenticated;

create or replace function public.najm_activity_versions_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind is distinct from 'base' then
    perform najm_activity_add(new.project_id, coalesce(auth.uid(), new.owner), 'v_' || coalesce(new.kind, 'edit'), new.label);
  end if;
  return new;
end $$;

create or replace function public.najm_activity_projects_tg() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid := auth.uid();
begin
  if new.published and not coalesce(old.published, false) then perform najm_activity_add(new.id, a, 'publish', null);
  elsif not new.published and coalesce(old.published, false) then perform najm_activity_add(new.id, a, 'unpublish', null); end if;
  if new.name is distinct from old.name then perform najm_activity_add(new.id, a, 'rename', new.name); end if;
  if new.domain is distinct from old.domain then perform najm_activity_add(new.id, a, 'domain', new.domain); end if;
  if new.owner is distinct from old.owner then perform najm_activity_add(new.id, a, 'transfer', null); end if;
  if new.archived_at is not null and old.archived_at is null then perform najm_activity_add(new.id, a, 'archive', null);
  elsif new.archived_at is null and old.archived_at is not null then perform najm_activity_add(new.id, a, 'unarchive', null); end if;
  return new;
end $$;

create or replace function public.najm_activity_members_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform najm_activity_add(new.project_id, auth.uid(), 'member_add', new.email || ' · ' || new.role);
  elsif tg_op = 'DELETE' then
    if exists(select 1 from najm_projects where id = old.project_id) then perform najm_activity_add(old.project_id, auth.uid(), 'member_remove', old.email); end if;
  elsif new.role is distinct from old.role or new.perms is distinct from old.perms then perform najm_activity_add(new.project_id, auth.uid(), 'member_role', new.email || ' · ' || new.role);
  end if;
  return coalesce(new, old);
end $$;

create or replace function public.najm_activity_files_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform najm_activity_add(new.project_id, coalesce(auth.uid(), new.saved_by), 'file', new.path);
  return new;
end $$;

revoke all on function public.najm_activity_versions_tg(), public.najm_activity_projects_tg(), public.najm_activity_members_tg(), public.najm_activity_files_tg() from public, anon, authenticated;

drop trigger if exists najm_activity_versions on public.najm_versions;
create trigger najm_activity_versions after insert on public.najm_versions for each row execute function public.najm_activity_versions_tg();
drop trigger if exists najm_activity_projects on public.najm_projects;
create trigger najm_activity_projects after update of published, name, domain, owner, archived_at on public.najm_projects for each row execute function public.najm_activity_projects_tg();
drop trigger if exists najm_activity_members on public.najm_members;
create trigger najm_activity_members after insert or update or delete on public.najm_members for each row execute function public.najm_activity_members_tg();
drop trigger if exists najm_activity_files on public.najm_file_history;
create trigger najm_activity_files after insert on public.najm_file_history for each row execute function public.najm_activity_files_tg();

-- Timeline for the owner, editors and admins: activity plus the data log, newest first, 60 per page.
create or replace function public.najm_project_activity(p_project uuid, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cut timestamptz := coalesce(p_before, now() + interval '1 minute');
begin
  if auth.uid() is null or not (najm_agent_can(p_project) or najm_is_admin()) then raise exception 'FORBIDDEN'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'who', x.who, 'action', x.action, 'detail', x.detail) order by x.at desc) from (
    select a.at, u.email who, a.action, a.detail from najm_project_activity a left join auth.users u on u.id = a.actor
      where a.project_id = p_project and a.at < cut
    union all
    select d.at, u.email, 'data_' || d.op, coalesce(d.collection, '') || coalesce(' · ' || d.summary, '') from najm_db_log d left join auth.users u on d.actor like 'user:%' and u.id::text = substr(d.actor, 6)
      where d.project_id = p_project and d.at < cut
    order by 1 desc limit 60) x), '[]'::jsonb);
end $$;
revoke all on function public.najm_project_activity(uuid, timestamptz) from public, anon;
grant execute on function public.najm_project_activity(uuid, timestamptz) to authenticated;
