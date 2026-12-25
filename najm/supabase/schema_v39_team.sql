-- v39 (11 Dec 2026): team workspace with shared billing. The account owner invites people once and they get the
-- chosen role on every project of the owner, including new ones. Their work is charged to the owner's stars (as for
-- project members), each member can have a monthly star limit, and the owner sees what each member spent this month.

alter table public.najm_credit_log add column if not exists actor uuid default auth.uid();
alter table public.najm_members add column if not exists team boolean not null default false;

create table if not exists public.najm_team_members (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'editor' check (role in ('editor', 'orders', 'viewer')),
  monthly_cap integer check (monthly_cap is null or monthly_cap between 0 and 1000000),
  created_at timestamptz not null default now(),
  unique (owner, email)
);
alter table public.najm_team_members enable row level security;
drop policy if exists najm_team_members_owner on public.najm_team_members;
create policy najm_team_members_owner on public.najm_team_members for select to authenticated using (owner = (select auth.uid()));

create or replace function public.najm_month_start() returns timestamptz language sql stable as $$
  select (date_trunc('month', now() at time zone 'Africa/Cairo')) at time zone 'Africa/Cairo'
$$;

-- Stars a member spent from the owner's balance since the start of this month (Cairo time).
create or replace function public.najm_team_spent(p_owner uuid, p_member uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(-delta), 0)::int from najm_credit_log
  where user_id = p_owner and actor = p_member and delta < 0 and created_at >= najm_month_start()
$$;
revoke all on function public.najm_team_spent(uuid, uuid) from public, anon, authenticated;

-- Owner adds or updates a team member: paid plan, at most 10 people. The member gets the role on every live project.
create or replace function public.najm_team_save(p_email text, p_role text default 'editor', p_cap integer default null) returns text
language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); r text := coalesce(p_role, 'editor'); pf najm_profiles; target uuid; n int;
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  if r not in ('editor', 'orders', 'viewer') then raise exception 'BAD_ROLE'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'BAD_EMAIL'; end if;
  if e = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'SELF'; end if;
  if p_cap is not null and (p_cap < 0 or p_cap > 1000000) then raise exception 'BAD_CAP'; end if;
  select * into pf from najm_profiles where id = auth.uid();
  if not (coalesce(pf.is_admin, false) or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  select count(*) into n from najm_team_members where owner = auth.uid();
  if n >= 10 and not exists (select 1 from najm_team_members where owner = auth.uid() and email = e) then raise exception 'LIMIT'; end if;
  insert into najm_team_members(owner, email, role, monthly_cap) values (auth.uid(), e, r, p_cap)
    on conflict (owner, email) do update set role = excluded.role, monthly_cap = excluded.monthly_cap;
  -- add to every live project; a project-only invite that already exists keeps its own role
  insert into najm_members(project_id, owner, email, role, team)
    select id, auth.uid(), e, r, true from najm_projects where owner = auth.uid() and archived_at is null
    on conflict (project_id, email) do update set role = excluded.role where najm_members.team;
  select id into target from auth.users where lower(email) = e limit 1;
  if target is not null and n = (select count(*) from najm_team_members where owner = auth.uid()) - 1 then
    perform najm_notify(target, 'info', 'انضممت إلى فريق', 'أضافك ' || coalesce(nullif(pf.full_name, ''), 'صاحب الحساب') || ' إلى فريقه في نجم. تجد مشاريع الفريق ضمن مشاريعك.', '/dashboard');
  end if;
  return case when target is null then 'pending' else 'ok' end;
end $$;
revoke all on function public.najm_team_save(text, text, integer) from public, anon;
grant execute on function public.najm_team_save(text, text, integer) to authenticated;

create or replace function public.najm_team_remove(p_email text) returns boolean
language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, '')));
begin
  delete from najm_team_members where owner = auth.uid() and email = e;
  if not found then return false; end if;
  delete from najm_members where owner = auth.uid() and email = e and team;
  return true;
end $$;
revoke all on function public.najm_team_remove(text) from public, anon;
grant execute on function public.najm_team_remove(text) to authenticated;

-- Owner's team page: members with this month's spend, plus the owner's own spend this month.
create or replace function public.najm_team_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('email', t.email, 'role', t.role, 'cap', t.monthly_cap, 'joined', u.id is not null,
        'spent', case when u.id is null then 0 else najm_team_spent(auth.uid(), u.id) end, 'created_at', t.created_at) order by t.id)
      from najm_team_members t left join auth.users u on lower(u.email) = t.email where t.owner = auth.uid()), '[]'::jsonb),
    'owner_spent', (select coalesce(sum(-delta), 0)::int from najm_credit_log where user_id = auth.uid() and delta < 0 and created_at >= najm_month_start() and (actor is null or actor = auth.uid())),
    'projects', (select count(*) from najm_projects where owner = auth.uid() and archived_at is null))
  where auth.uid() is not null
$$;
revoke all on function public.najm_team_list() from public, anon;
grant execute on function public.najm_team_list() to authenticated;

-- New projects get the team automatically.
create or replace function public.najm_team_on_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into najm_members(project_id, owner, email, role, team)
    select new.id, new.owner, t.email, t.role, true from najm_team_members t where t.owner = new.owner
    on conflict (project_id, email) do nothing;
  return new;
end $$;
drop trigger if exists najm_team_on_project on public.najm_projects;
create trigger najm_team_on_project after insert on public.najm_projects for each row execute function public.najm_team_on_project();

-- The payer's balance as a member sees it: a member with a monthly limit sees no more than what is left of it, so
-- every existing balance check (build, edit, plan, automation AI) stops at the limit.
create or replace function public.najm_payer(p_project uuid) returns json
language plpgsql stable security definer set search_path = public as $$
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
    'cap', cap, 'cap_left', lft);
end $$;
