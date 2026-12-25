-- v68: operations console for Najm admins.
-- 1. Feature flags: switches the platform owner can turn on to pause a part of Najm (for example during a
--    provider outage). Every change is written to najm_admin_log.
-- 2. Build queue: the builds running now, with a way to release one that is stuck.

create table if not exists public.najm_flags (
  key text primary key check (key in ('builds_paused', 'studio_paused', 'mcp_paused', 'imports_paused')),
  enabled boolean not null default false,
  note text check (note is null or char_length(note) <= 200),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.najm_flags enable row level security;
-- no table policies: reads and writes go through the functions below

insert into public.najm_flags(key) values ('builds_paused'), ('studio_paused'), ('mcp_paused'), ('imports_paused')
  on conflict (key) do nothing;

-- Is a switch on? Callable by anyone (the app checks it before the paused work); returns false for unknown keys.
create or replace function public.najm_flag_on(p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from najm_flags where key = p_key), false)
$$;

create or replace function public.najm_admin_flags()
returns table(key text, enabled boolean, note text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if najm_admin_role() is null then raise exception 'FORBIDDEN'; end if;
  return query select f.key, f.enabled, f.note, f.updated_at from najm_flags f order by f.key;
end $$;

create or replace function public.najm_admin_set_flag(p_key text, p_enabled boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(najm_admin_role(), '') <> 'owner' then raise exception 'FORBIDDEN'; end if;
  update najm_flags set enabled = coalesce(p_enabled, false), note = nullif(left(btrim(coalesce(p_note, '')), 200), ''),
    updated_by = auth.uid(), updated_at = now() where key = p_key;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into najm_admin_log(action, target, detail) values ('flag', p_key, case when p_enabled then 'on' else 'off' end || coalesce(': ' || nullif(btrim(coalesce(p_note, '')), ''), ''));
end $$;

-- Builds running now (or marked running), oldest first.
create or replace function public.najm_admin_builds()
returns table(id uuid, name text, owner uuid, model text, building_since timestamptz, minutes int)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(najm_admin_role(), '') not in ('owner', 'support') then raise exception 'FORBIDDEN'; end if;
  return query select p.id, p.name, p.owner, p.model, p.building_since,
    (extract(epoch from (now() - p.building_since)) / 60)::int
    from najm_projects p where p.building_since is not null order by p.building_since limit 100;
end $$;

-- Release a build marked running for more than 10 minutes, so its owner can build again.
create or replace function public.najm_admin_release_build(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(najm_admin_role(), '') not in ('owner', 'support') then raise exception 'FORBIDDEN'; end if;
  update najm_projects set building_since = null where id = p_project and building_since < now() - interval '10 minutes';
  if not found then raise exception 'NOT_STUCK'; end if;
  insert into najm_admin_log(action, target, detail) values ('release_build', p_project::text, null);
end $$;

revoke all on function public.najm_admin_flags(), public.najm_admin_set_flag(text, boolean, text), public.najm_admin_builds(), public.najm_admin_release_build(uuid) from public, anon;
grant execute on function public.najm_admin_flags(), public.najm_admin_set_flag(text, boolean, text), public.najm_admin_builds(), public.najm_admin_release_build(uuid) to authenticated;
