-- NAJM v57: limited, logged support access. The owner allows Najm support to look at one project for a few hours;
-- a Najm admin can then open it read-only, every look is logged, and the owner sees the log and can end access anytime.

create table if not exists public.najm_support_grants (
  project_id uuid primary key references public.najm_projects(id) on delete cascade,
  granted_by uuid not null references auth.users(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 500),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.najm_support_grants enable row level security;
revoke all on public.najm_support_grants from anon, authenticated;
grant select on public.najm_support_grants to authenticated;
drop policy if exists najm_support_grants_sel on public.najm_support_grants;
create policy najm_support_grants_sel on public.najm_support_grants for select to authenticated using (najm_owns(project_id) or najm_is_admin());

create table if not exists public.najm_support_log (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  actor uuid references auth.users(id) on delete set null,
  action text not null check (action in ('granted', 'revoked', 'viewed')),
  at timestamptz not null default now()
);
create index if not exists najm_support_log_project_idx on public.najm_support_log (project_id, at desc);
alter table public.najm_support_log enable row level security;
revoke all on public.najm_support_log from anon, authenticated;
grant select on public.najm_support_log to authenticated;
drop policy if exists najm_support_log_sel on public.najm_support_log;
create policy najm_support_log_sel on public.najm_support_log for select to authenticated using (najm_owns(project_id) or najm_is_admin());

-- the owner allows support for 1 to 72 hours
create or replace function public.najm_support_grant(p_project uuid, p_hours int, p_reason text default null) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz; nm text;
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'OWNER_ONLY'; end if;
  if p_hours is null or p_hours < 1 or p_hours > 72 then raise exception 'BAD_HOURS'; end if;
  v_until := now() + make_interval(hours => p_hours);
  insert into najm_support_grants(project_id, granted_by, reason, expires_at) values (p_project, auth.uid(), left(nullif(trim(p_reason), ''), 500), v_until)
    on conflict (project_id) do update set granted_by = excluded.granted_by, reason = excluded.reason, expires_at = excluded.expires_at, created_at = now();
  insert into najm_support_log(project_id, actor, action) values (p_project, auth.uid(), 'granted');
  select name into nm from najm_projects where id = p_project;
  insert into najm_notifications(user_id, kind, title, body, link)
    select id, 'support', 'طلب دعم: ' || left(coalesce(nm, ''), 80), left(coalesce(nullif(trim(p_reason), ''), 'سمح صاحب المشروع للدعم بالاطلاع عليه.'), 500), '/admin?support=' || p_project::text
    from najm_profiles where is_admin;
  return v_until;
end $$;

create or replace function public.najm_support_revoke(p_project uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'OWNER_ONLY'; end if;
  delete from najm_support_grants where project_id = p_project;
  if found then insert into najm_support_log(project_id, actor, action) values (p_project, auth.uid(), 'revoked'); end if;
  return true;
end $$;

-- a Najm admin opens a project read-only while the owner's permission lasts; every opening is logged
create or replace function public.najm_support_open(p_project uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g najm_support_grants; p record;
begin
  if not najm_is_admin() then raise exception 'ADMIN_ONLY'; end if;
  select * into g from najm_support_grants where project_id = p_project and expires_at > now();
  if g.project_id is null then raise exception 'NO_GRANT'; end if;
  select id, name, kind, html, prompt, updated_at, published, slug into p from najm_projects where id = p_project;
  insert into najm_support_log(project_id, actor, action) values (p_project, auth.uid(), 'viewed');
  return jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'html', p.html, 'prompt', p.prompt, 'updated_at', p.updated_at, 'published', p.published, 'slug', p.slug, 'reason', g.reason, 'expires_at', g.expires_at);
end $$;

-- the open permissions, for the admin page
create or replace function public.najm_support_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_is_admin() then raise exception 'ADMIN_ONLY'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('project_id', g.project_id, 'name', p.name, 'reason', g.reason, 'expires_at', g.expires_at, 'created_at', g.created_at) order by g.created_at desc)
    from najm_support_grants g join najm_projects p on p.id = g.project_id where g.expires_at > now()), '[]'::jsonb);
end $$;

revoke all on function public.najm_support_grant(uuid, int, text), public.najm_support_revoke(uuid), public.najm_support_open(uuid), public.najm_support_list() from public, anon;
grant execute on function public.najm_support_grant(uuid, int, text), public.najm_support_revoke(uuid), public.najm_support_open(uuid), public.najm_support_list() to authenticated;
