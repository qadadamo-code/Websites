-- v31: site tests and the quality gate before publishing (11 Dec 2026).
-- A test run = the browser half (hidden frames at phone, tablet and desktop widths, run in the owner's browser)
-- + the server half (scripts that do not parse, a cut page, critical safety findings). /api/check stores one row
-- per run through najm_check_save, which needs the server secret, so a browser cannot write a passing result.
-- The publish guard (when setting publish_gate = 'on') refuses to publish a page whose current code has no
-- passing run. Browser-only critical problems can be published after the owner confirms (ack); critical problems
-- the server found cannot. Admins are not blocked. Rollback: update najm_settings set value='off' where key='publish_gate'.

create table if not exists public.najm_site_checks (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  html_hash text not null,
  target text not null default 'live' check (target in ('live', 'draft')),
  critical int not null default 0,
  server_critical int not null default 0,
  warnings int not null default 0,
  report jsonb not null default '{}'::jsonb,
  ack boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists najm_site_checks_p on public.najm_site_checks(project_id, created_at desc);
alter table public.najm_site_checks enable row level security;
drop policy if exists najm_site_checks_sel on public.najm_site_checks;
create policy najm_site_checks_sel on public.najm_site_checks for select using (najm_owns(project_id) or najm_member_of(project_id) or najm_is_admin());
revoke insert, update, delete on public.najm_site_checks from anon, authenticated;

create or replace function public.najm_check_save(p_secret text, p_project uuid, p_hash text, p_target text, p_critical int, p_server_critical int, p_warnings int, p_report jsonb, p_ack boolean, p_by uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  insert into najm_site_checks(project_id, html_hash, target, critical, server_critical, warnings, report, ack, created_by)
  values (p_project, left(p_hash, 80), case when p_target = 'draft' then 'draft' else 'live' end, greatest(0, p_critical), greatest(0, p_server_critical), greatest(0, p_warnings), coalesce(p_report, '{}'::jsonb), coalesce(p_ack, false), p_by)
  returning id into v_id;
  -- keep the last 30 runs per project
  delete from najm_site_checks where project_id = p_project and id in (select id from najm_site_checks where project_id = p_project order by id desc offset 30);
  return v_id;
end $$;
revoke execute on function public.najm_check_save(text, uuid, text, text, int, int, int, jsonb, boolean, uuid) from public, anon, authenticated;
grant execute on function public.najm_check_save(text, uuid, text, text, int, int, int, jsonb, boolean, uuid) to anon, authenticated;

insert into public.najm_settings(key, value) values ('publish_gate', 'off') on conflict (key) do nothing;

create or replace function public.najm_publish_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare ok boolean; adm boolean; gate text; h text;
begin
  if new.published is true and coalesce(old.published, false) is false then
    select (is_admin or (plan is not null and plan <> 'free' and (plan_expires_at is null or plan_expires_at > now()))), is_admin into ok, adm from najm_profiles where id = new.owner;
    if not coalesce(ok, false) then raise exception 'PLAN_REQUIRED'; end if;
    select value into gate from najm_settings where key = 'publish_gate';
    if coalesce(gate, 'off') = 'on' and not coalesce(adm, false) then
      h := encode(sha256(convert_to(coalesce(new.html, ''), 'UTF8')), 'hex');
      if not exists (select 1 from najm_site_checks c where c.project_id = new.id and c.html_hash = h and c.target = 'live'
          and c.created_at > now() - interval '3 days' and c.server_critical = 0 and (c.critical = 0 or c.ack)) then
        raise exception 'CHECK_REQUIRED';
      end if;
    end if;
  end if;
  return new;
end $$;
