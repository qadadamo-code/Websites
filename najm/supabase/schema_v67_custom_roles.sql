-- v67: custom member roles with fine-grained permissions inside a project.
-- A member keeps one of the five fixed roles, or gets role 'custom' with any mix of
-- permissions: edit (builder), orders, data, analytics. Viewing the site is always allowed.
-- All access checks go through najm_member_has(project, perm), so the old roles keep
-- exactly the access they had before.

alter table public.najm_members add column if not exists perms text[];

alter table public.najm_members drop constraint if exists najm_members_role_chk;
alter table public.najm_members add constraint najm_members_role_chk
  check (role = any (array['editor','orders','viewer','data','analyst','custom']));
alter table public.najm_members drop constraint if exists najm_members_perms_chk;
alter table public.najm_members add constraint najm_members_perms_chk
  check (perms is null or (perms <@ array['edit','orders','data','analytics']::text[] and cardinality(perms) <= 4));

-- Does the signed-in member hold this permission in the project?
create or replace function public.najm_member_has(p_project uuid, p_perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case m.role
      when 'editor' then p_perm = 'edit'
      when 'orders' then p_perm = 'orders'
      when 'data' then p_perm = 'data'
      when 'analyst' then p_perm = 'analytics'
      when 'custom' then p_perm = any(coalesce(m.perms, '{}'::text[]))
      else false end
    from najm_members m where m.project_id = p_project
      and m.email = lower(coalesce(auth.jwt() ->> 'email', '')) and m.email <> '' limit 1), false)
$$;

-- The signed-in member's permissions in the project, for the app to route and show pages.
create or replace function public.najm_member_perms(p_project uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select case m.role
      when 'editor' then array['edit'] when 'orders' then array['orders'] when 'data' then array['data']
      when 'analyst' then array['analytics'] when 'custom' then coalesce(m.perms, '{}'::text[]) else '{}'::text[] end
  from najm_members m where m.project_id = p_project
    and m.email = lower(coalesce(auth.jwt() ->> 'email', '')) and m.email <> '' limit 1
$$;

create or replace function public.najm_member_edits(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select najm_member_has(p_project, 'edit')
$$;

-- Swap the role-equality checks inside existing functions for permission checks.
do $$
declare
  fixes text[][] := array[
    array['public.najm_member_event_status(bigint,text)', 'najm_member_role(ev.project_id) = ''orders''', 'najm_member_has(ev.project_id, ''orders'')'],
    array['public.najm_project_daily(uuid,integer)', 'najm_member_role(p_project) = ''analyst''', 'najm_member_has(p_project, ''analytics'')'],
    array['public.najm_collection_check(uuid,text,jsonb)', 'najm_member_role(p_project) = ''data''', 'najm_member_has(p_project, ''data'')'],
    array['public.najm_live_get(uuid)', 'najm_member_role(p_project) = ''editor''', 'najm_member_has(p_project, ''edit'')']
  ];
  i int; d text; nd text;
begin
  for i in 1 .. array_length(fixes, 1) loop
    d := pg_get_functiondef(fixes[i][1]::regprocedure);
    nd := replace(d, fixes[i][2], fixes[i][3]);
    if nd = d then raise exception 'v67: pattern not found in %', fixes[i][1]; end if;
    execute nd;
  end loop;
end $$;

-- Row access for members by permission.
drop policy if exists najm_events_member_sel on public.najm_events;
create policy najm_events_member_sel on public.najm_events for select
  using (najm_member_has(project_id, 'orders') and type = any (array['order','booking','contact','whatsapp','review']));
drop policy if exists najm_events_analyst_sel on public.najm_events;
create policy najm_events_analyst_sel on public.najm_events for select
  using (najm_member_has(project_id, 'analytics'));
drop policy if exists najm_records_member_data on public.najm_records;
create policy najm_records_member_data on public.najm_records for all
  using (najm_member_has(project_id, 'data')) with check (najm_member_has(project_id, 'data'));
drop policy if exists najm_collections_write on public.najm_collections;
create policy najm_collections_write on public.najm_collections for all
  using (najm_owns(project_id) or najm_member_edits(project_id) or najm_member_has(project_id, 'data'))
  with check (najm_owns(project_id) or najm_member_edits(project_id) or najm_member_has(project_id, 'data'));

-- Clean a permission list: known values only, no repeats, in a fixed order.
create or replace function public.najm_clean_perms(p text[])
returns text[] language sql immutable set search_path = public as $$
  select coalesce(array_agg(x order by array_position(array['edit','orders','data','analytics'], x)), '{}'::text[])
  from (select distinct x from unnest(coalesce(p, '{}'::text[])) x where x = any (array['edit','orders','data','analytics'])) s
$$;

create or replace function public.najm_member_link(p_project uuid, p_role text, p_perms text[])
returns text language sql immutable set search_path = public as $$
  select '/' || case
    when p_role = 'editor' or (p_role = 'custom' and 'edit' = any(p_perms)) then 'build/' || p_project
    when p_role = 'orders' or (p_role = 'custom' and 'orders' = any(p_perms)) then 'p/' || p_project || '/orders'
    when p_role = 'data' or (p_role = 'custom' and 'data' = any(p_perms)) then 'p/' || p_project || '/data'
    when p_role = 'analyst' or (p_role = 'custom' and 'analytics' = any(p_perms)) then 'p/' || p_project || '/insights'
    else 'p/' || p_project || '/view' end
$$;

drop function if exists public.najm_invite_member(uuid, text, text);
create or replace function public.najm_invite_member(p_project uuid, p_email text, p_role text default 'editor', p_perms text[] default null)
returns text language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); r text := coalesce(p_role, 'editor'); ps text[]; pr najm_projects; pf najm_profiles; n int; target uuid;
begin
  select * into pr from najm_projects where id = p_project and owner = auth.uid();
  if pr.id is null then raise exception 'NOT_FOUND'; end if;
  if r not in ('editor', 'orders', 'viewer', 'data', 'analyst', 'custom') then raise exception 'BAD_ROLE'; end if;
  ps := case when r = 'custom' then najm_clean_perms(p_perms) else null end;
  if r = 'custom' and cardinality(ps) = 0 then raise exception 'NO_PERMS'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'BAD_EMAIL'; end if;
  if e = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'SELF'; end if;
  select * into pf from najm_profiles where id = auth.uid();
  if not (pf.is_admin or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  select count(*) into n from najm_members where project_id = p_project;
  if n >= 5 and not exists(select 1 from najm_members where project_id = p_project and email = e) then raise exception 'LIMIT'; end if;
  insert into najm_members(project_id, owner, email, role, perms) values (p_project, auth.uid(), e, r, ps)
    on conflict (project_id, email) do update set role = excluded.role, perms = excluded.perms;
  select id into target from auth.users where lower(email) = e limit 1;
  if target is not null then
    perform najm_notify(target, 'info', 'دعوة إلى مشروع',
      'أُضفت عضواً في مشروع «' || pr.name || '» ' || case r when 'orders' then 'لمتابعة الطلبات والحجوزات.' when 'viewer' then 'للاطلاع على المشروع.'
        when 'data' then 'لإدارة جداول البيانات.' when 'analyst' then 'للاطلاع على التحليلات.' when 'custom' then 'بصلاحيات حدّدها صاحب المشروع.' else 'لتعديله في المنشئ.' end || ' تجده ضمن مشاريعك.',
      najm_member_link(p_project, r, ps));
    return 'notified';
  end if;
  return 'pending';
end $$;

drop function if exists public.najm_set_member_role(bigint, text);
create or replace function public.najm_set_member_role(p_member bigint, p_role text, p_perms text[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare ps text[];
begin
  if p_role not in ('editor', 'orders', 'viewer', 'data', 'analyst', 'custom') then raise exception 'BAD_ROLE'; end if;
  ps := case when p_role = 'custom' then najm_clean_perms(p_perms) else null end;
  if p_role = 'custom' and cardinality(ps) = 0 then raise exception 'NO_PERMS'; end if;
  update najm_members set role = p_role, perms = ps where id = p_member and owner = auth.uid() and najm_owns(project_id);
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- najm_payer also reports the member's permissions.
create or replace function public.najm_payer(p_project uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare pr najm_projects; pf najm_profiles; cap int; lft int; me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  select * into pr from najm_projects where id = p_project;
  if pr.id is null or not (pr.owner = auth.uid() or najm_member_of(p_project)) then return null; end if;
  select * into pf from najm_profiles where id = pr.owner;
  if pr.owner <> auth.uid() then
    select monthly_cap into cap from najm_team_members where owner = pr.owner and email = me;
    if cap is not null then lft := greatest(cap - najm_team_spent(pr.owner, auth.uid()), 0); end if;
  end if;
  return json_build_object('credits', case when lft is null then pf.credits else least(pf.credits, lft) end, 'plan', pf.plan, 'plan_expires_at', pf.plan_expires_at, 'is_admin', pf.is_admin,
    'member', pr.owner <> auth.uid(), 'role', case when pr.owner = auth.uid() then 'owner' else coalesce(najm_member_role(p_project), 'editor') end,
    'perms', case when pr.owner = auth.uid() then null else najm_member_perms(p_project) end,
    'cap', cap, 'cap_left', lft);
end $$;
