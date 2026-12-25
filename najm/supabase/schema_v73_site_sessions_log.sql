-- NAJM v73 (12 Dec 2026): sessions and an activity log for the customer accounts of published sites.
-- A customer (or the site owner) can sign the account out on every device at once; every sign-in and security change
-- is recorded with the time and a short device name, and both the customer and the owner can read it.

alter table public.najm_site_customers add column if not exists sessions_after timestamptz;

create table if not exists public.najm_site_account_events (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  customer_id bigint not null references public.najm_site_customers(id) on delete cascade,
  kind text not null check (kind in ('signin_code','signin_password','signin_google','signout','signout_all','password_set','two_step_on','two_step_off','owner_signout_all','suspended','unsuspended')),
  device text not null default '',
  ip_hash text not null default '',
  at timestamptz not null default now()
);
create index if not exists najm_site_account_events_c on public.najm_site_account_events(customer_id, at desc);
alter table public.najm_site_account_events enable row level security;
-- no policies: only the functions below read or write it.

-- Is this session still good? The cookie carries when it was issued; a sign-out-everywhere after that ends it.
create or replace function public.najm_site_session_ok(p_secret text, p_slug text, p_id bigint, p_issued timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select najm_secret_ok(p_secret) and exists (
    select 1 from najm_site_customers c join najm_projects p on p.id = c.project_id
    where c.id = p_id and p.slug = lower(p_slug) and c.suspended_at is null
      and (c.sessions_after is null or p_issued >= date_trunc('second', c.sessions_after)))
$$;
revoke all on function public.najm_site_session_ok(text, text, bigint, timestamptz) from public;
grant execute on function public.najm_site_session_ok(text, text, bigint, timestamptz) to anon, authenticated;

create or replace function public.najm_site_account_log(p_secret text, p_slug text, p_id bigint, p_kind text, p_device text, p_ip text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select c.project_id into pid from najm_site_customers c join najm_projects p on p.id = c.project_id where c.id = p_id and p.slug = lower(p_slug);
  if pid is null then return false; end if;
  insert into najm_site_account_events(project_id, customer_id, kind, device, ip_hash)
    values (pid, p_id, p_kind, left(coalesce(p_device, ''), 80), left(coalesce(p_ip, ''), 16));
  -- keep the latest 100 events per customer
  delete from najm_site_account_events where customer_id = p_id and id < (select min(id) from (select id from najm_site_account_events where customer_id = p_id order by id desc limit 100) t);
  return true;
end $$;
revoke all on function public.najm_site_account_log(text, text, bigint, text, text, text) from public;
grant execute on function public.najm_site_account_log(text, text, bigint, text, text, text) to anon, authenticated;

-- The customer: sign out everywhere, and read their own recent activity.
create or replace function public.najm_site_signout_all(p_secret text, p_slug text, p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_site_customers c set sessions_after = now() from najm_projects p where p.id = c.project_id and c.id = p_id and p.slug = lower(p_slug);
  return found;
end $$;
revoke all on function public.najm_site_signout_all(text, text, bigint) from public;
grant execute on function public.najm_site_signout_all(text, text, bigint) to anon, authenticated;

create or replace function public.najm_site_my_events(p_secret text, p_slug text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'device', e.device, 'at', e.at) order by e.id desc)
    from (select e.* from najm_site_account_events e join najm_projects p on p.id = e.project_id
          where e.customer_id = p_id and p.slug = lower(p_slug) order by e.id desc limit 30) e), '[]'::jsonb);
end $$;
revoke all on function public.najm_site_my_events(text, text, bigint) from public;
grant execute on function public.najm_site_my_events(text, text, bigint) to anon, authenticated;

-- The owner (or a member who manages data): a customer's activity, and signing them out everywhere.
create or replace function public.najm_site_customer_events(p_project uuid, p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when najm_owns(p_project) or najm_member_has(p_project, 'data') then coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'device', device, 'at', at) order by id desc)
    from (select * from najm_site_account_events where project_id = p_project and customer_id = p_id order by id desc limit 50) e), '[]'::jsonb) end
$$;
revoke all on function public.najm_site_customer_events(uuid, bigint) from public, anon;
grant execute on function public.najm_site_customer_events(uuid, bigint) to authenticated;

create or replace function public.najm_site_customer_signout_all(p_project uuid, p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not (najm_owns(p_project) or najm_member_has(p_project, 'data')) then raise exception 'forbidden'; end if;
  update najm_site_customers set sessions_after = now() where id = p_id and project_id = p_project;
  if not found then return false; end if;
  insert into najm_site_account_events(project_id, customer_id, kind, device) values (p_project, p_id, 'owner_signout_all', 'owner');
  return true;
end $$;
revoke all on function public.najm_site_customer_signout_all(uuid, bigint) from public, anon;
grant execute on function public.najm_site_customer_signout_all(uuid, bigint) to authenticated;

-- The owner's suspend switch also lands in the log.
do $p$
declare src text;
begin
  src := pg_get_functiondef('public.najm_site_customer_suspend(uuid, bigint, boolean)'::regprocedure);
  if position('najm_site_account_events' in src) > 0 then return; end if;
  if position('where id = p_id and project_id = p_project;' in src) = 0 then raise exception 'najm v73: suspend pattern not found'; end if;
  src := replace(src, 'where id = p_id and project_id = p_project;',
    'where id = p_id and project_id = p_project;
  if found then insert into najm_site_account_events(project_id, customer_id, kind, device) values (p_project, p_id, case when p_on then ''suspended'' else ''unsuspended'' end, ''owner''); end if;');
  execute src;
end $p$;
