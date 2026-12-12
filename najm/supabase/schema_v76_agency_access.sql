-- v76: agency client portal. A client of an approved agency chooses what the agency may see or do:
--   none   : nothing beyond the existing client list (name, plan, join date, commission)
--   report : usage counts (projects, published sites, stars balance and spend, last activity)
--   manage : the report plus editor access to every project (added as a project member, removed on downgrade)
-- The client decides and can withdraw at any time; the agency is notified of each change.

create table if not exists public.najm_agency_access (
  client uuid primary key references auth.users(id) on delete cascade,
  agency uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('report', 'manage')),
  granted_at timestamptz not null default now()
);
alter table public.najm_agency_access enable row level security;
create index if not exists najm_agency_access_agency on public.najm_agency_access(agency);

alter table public.najm_members add column if not exists via_agency boolean not null default false;

-- the approved agency that manages the current user (via the referral link), or null
create or replace function public.najm_my_agency_id() returns uuid
language sql stable security definer set search_path = public as $$
  select a.user_id from najm_profiles p join najm_agencies a on a.user_id = p.referred_by
  where p.id = auth.uid() and a.status = 'approved'
$$;

-- internal: add or remove the agency as an editor on all of a client's projects
create or replace function public.najm_agency_sync_members(p_client uuid, p_agency uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  select lower(email) into e from auth.users where id = p_agency;
  if e is null or e = '' then return; end if;
  if p_on then
    insert into najm_members(project_id, owner, email, role, perms, via_agency)
      select pr.id, p_client, e, 'editor', null, true from najm_projects pr
      where pr.owner = p_client and pr.archived_at is null
      on conflict (project_id, email) do nothing;
  else
    delete from najm_members where owner = p_client and email = e and via_agency;
  end if;
end $$;
revoke all on function public.najm_agency_sync_members(uuid, uuid, boolean) from public, anon, authenticated;

-- client: what my agency may see
create or replace function public.najm_agency_access_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ag uuid := najm_my_agency_id(); a najm_agencies; s text; pf najm_profiles;
begin
  if ag is null then return null; end if;
  select * into a from najm_agencies where user_id = ag;
  select scope into s from najm_agency_access where client = auth.uid() and agency = ag;
  select * into pf from najm_profiles where id = auth.uid();
  return jsonb_build_object('name', a.name, 'logo', a.logo, 'scope', coalesce(s, 'none'),
    'can_manage', coalesce(pf.is_admin, false) or (pf.plan <> 'free' and pf.plan_expires_at > now()));
end $$;

-- client: set what my agency may see
create or replace function public.najm_agency_access_set(p_scope text) returns text
language plpgsql security definer set search_path = public as $$
declare ag uuid := najm_my_agency_id(); old text; pf najm_profiles; nm text;
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  if ag is null then raise exception 'NO_AGENCY'; end if;
  if p_scope not in ('none', 'report', 'manage') then raise exception 'BAD_SCOPE'; end if;
  select * into pf from najm_profiles where id = auth.uid();
  if p_scope = 'manage' and not (coalesce(pf.is_admin, false) or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  select scope into old from najm_agency_access where client = auth.uid();
  old := coalesce(old, 'none');
  if old = p_scope then return p_scope; end if;
  if p_scope = 'none' then delete from najm_agency_access where client = auth.uid();
  else insert into najm_agency_access(client, agency, scope) values (auth.uid(), ag, p_scope)
    on conflict (client) do update set agency = excluded.agency, scope = excluded.scope, granted_at = now();
  end if;
  perform najm_agency_sync_members(auth.uid(), ag, p_scope = 'manage');
  nm := coalesce(nullif(pf.full_name, ''), 'أحد عملائك');
  perform najm_notify(ag, 'info', 'صلاحيات عميل',
    nm || case p_scope when 'manage' then ' منح وكالتك الاطلاع على الاستخدام وتعديل كل مشاريعه.'
      when 'report' then ' منح وكالتك الاطلاع على تقرير استخدامه.' else ' أوقف اطلاع وكالتك على حسابه.' end, '/account');
  return p_scope;
end $$;

-- agency: report on clients who granted access
create or replace function public.najm_agency_clients() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists(select 1 from najm_agencies where user_id = auth.uid() and status = 'approved') then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'name', coalesce(nullif(p.full_name, ''), '—'), 'company', p.company, 'plan', p.plan, 'scope', x.scope, 'granted_at', x.granted_at,
      'last_seen', p.last_seen_at, 'stars', p.credits,
      'spent_30d', (select coalesce(-sum(l.delta), 0) from najm_credit_log l where l.user_id = p.id and l.delta < 0 and l.created_at > now() - interval '30 days'),
      'projects', (select count(*) from najm_projects pr where pr.owner = p.id and pr.archived_at is null),
      'published', (select count(*) from najm_projects pr where pr.owner = p.id and pr.archived_at is null and pr.published),
      'list', case when x.scope = 'manage' then (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name, 'published', pr.published, 'updated_at', pr.updated_at) order by pr.updated_at desc), '[]'::jsonb)
        from (select * from najm_projects pr where pr.owner = p.id and pr.archived_at is null order by pr.updated_at desc limit 50) pr) end
    ) order by p.last_seen_at desc nulls last)
    from najm_agency_access x join najm_profiles p on p.id = x.client
    where x.agency = auth.uid() and p.referred_by = auth.uid()), '[]'::jsonb);
end $$;

-- new projects of a client who granted "manage" get the agency as editor
create or replace function public.najm_agency_project_tg() returns trigger
language plpgsql security definer set search_path = public as $$
declare ag uuid; e text;
begin
  select x.agency into ag from najm_agency_access x join najm_agencies a on a.user_id = x.agency and a.status = 'approved'
    join najm_profiles p on p.id = x.client and p.referred_by = x.agency
    where x.client = new.owner and x.scope = 'manage';
  if ag is null then return new; end if;
  select lower(email) into e from auth.users where id = ag;
  if e is not null and e <> '' then
    insert into najm_members(project_id, owner, email, role, perms, via_agency) values (new.id, new.owner, e, 'editor', null, true)
      on conflict (project_id, email) do nothing;
  end if;
  return new;
end $$;
revoke all on function public.najm_agency_project_tg() from public, anon, authenticated;
drop trigger if exists najm_agency_project on public.najm_projects;
create trigger najm_agency_project after insert on public.najm_projects for each row execute function public.najm_agency_project_tg();

-- an agency that is no longer approved loses every client grant and the project access that came with it
create or replace function public.najm_agency_status_tg() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if old.status = 'approved' and new.status <> 'approved' then
    for r in select client from najm_agency_access where agency = new.user_id loop
      perform najm_agency_sync_members(r.client, new.user_id, false);
    end loop;
    delete from najm_agency_access where agency = new.user_id;
  end if;
  return new;
end $$;
revoke all on function public.najm_agency_status_tg() from public, anon, authenticated;
drop trigger if exists najm_agency_status on public.najm_agencies;
create trigger najm_agency_status after update of status on public.najm_agencies for each row execute function public.najm_agency_status_tg();

revoke all on function public.najm_my_agency_id(), public.najm_agency_access_get(), public.najm_agency_access_set(text), public.najm_agency_clients() from public, anon;
grant execute on function public.najm_agency_access_get(), public.najm_agency_access_set(text), public.najm_agency_clients() to authenticated;
revoke all on function public.najm_my_agency_id() from authenticated;
