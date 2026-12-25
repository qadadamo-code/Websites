-- v64: free trial. A free account may publish the first design Najm built for it on a Najm link, with the Najm badge,
-- for trial_days (7). No extra stars, no editing. Only the exact page the server built can go live: the server records
-- its hash, and any later change to the page takes it offline. One trial per account, confirmed email or phone, and a
-- daily cap on new trials. When the trial ends the site goes offline and the owner is told.

insert into public.najm_settings(key, value) values ('trial_days', '7'), ('trial_daily_cap', '300') on conflict (key) do nothing;

create table if not exists public.najm_trials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  project_id uuid references public.najm_projects(id) on delete set null,
  html_hash text not null,
  built_at timestamptz not null default now(),
  published_at timestamptz,
  until timestamptz,
  ended_at timestamptz
);
alter table public.najm_trials enable row level security;
drop policy if exists najm_trials_self on public.najm_trials;
create policy najm_trials_self on public.najm_trials for select using (user_id = auth.uid() or najm_is_admin());

-- Server only: remember the page the starter build produced. Changes nothing once the trial has started.
create or replace function public.najm_trial_mark(p_secret text, p_user uuid, p_project uuid, p_hash text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  if not exists (select 1 from najm_projects where id = p_project and owner = p_user) then return false; end if;
  insert into najm_trials(user_id, project_id, html_hash, built_at) values (p_user, p_project, p_hash, now())
  on conflict (user_id) do update set project_id = excluded.project_id, html_hash = excluded.html_hash, built_at = now()
    where najm_trials.published_at is null;
  return true;
end $$;
revoke execute on function public.najm_trial_mark(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.najm_trial_mark(text, uuid, uuid, text) to anon, authenticated;

create or replace function public.najm_paid(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin or najm_effective_plan(plan, plan_expires_at) <> 'free' from najm_profiles where id = p_user), false)
$$;

create or replace function public.najm_publish_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare ok boolean; adm boolean; gate text; h text; tr najm_trials%rowtype; confirmed boolean; cap int; days int;
begin
  if new.published is true and coalesce(old.published, false) is false then
    select (is_admin or (plan is not null and plan <> 'free' and (plan_expires_at is null or plan_expires_at > now()))), is_admin into ok, adm from najm_profiles where id = new.owner;
    if not coalesce(ok, false) then
      -- free trial: only the exact page Najm built, once per account, for trial_days
      select * into tr from najm_trials where user_id = new.owner;
      if not found then raise exception 'PLAN_REQUIRED'; end if;
      if tr.project_id is distinct from new.id then raise exception 'TRIAL_USED'; end if;
      if tr.until is not null and tr.until <= now() then raise exception 'TRIAL_ENDED'; end if;
      if encode(sha256(convert_to(coalesce(new.html, ''), 'UTF8')), 'hex') <> tr.html_hash then raise exception 'TRIAL_CHANGED'; end if;
      select (u.email_confirmed_at is not null or u.phone_confirmed_at is not null) into confirmed from auth.users u where u.id = new.owner;
      if not coalesce(confirmed, false) then raise exception 'TRIAL_CONFIRM'; end if;
      if tr.published_at is null then
        cap := najm_setting_num('trial_daily_cap', 300)::int;
        if (select count(*) from najm_trials where published_at > now() - interval '1 day') >= cap then raise exception 'TRIAL_FULL'; end if;
        days := greatest(1, least(30, najm_setting_num('trial_days', 7)::int));
        update najm_trials set published_at = now(), until = now() + make_interval(days => days) where user_id = new.owner;
      end if;
      return new;
    end if;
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

-- A trial site that changes from the page Najm built goes offline (the owner may not edit on the free plan).
create or replace function public.najm_trial_html_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare hh text;
begin
  if new.published and new.html is distinct from old.html and not najm_paid(new.owner) then
    select html_hash into hh from najm_trials where user_id = new.owner and project_id = new.id;
    if hh is not null and encode(sha256(convert_to(coalesce(new.html, ''), 'UTF8')), 'hex') <> hh then
      new.published := false;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists najm_trial_html_guard_t on public.najm_projects;
create trigger najm_trial_html_guard_t before update of html on public.najm_projects for each row execute function public.najm_trial_html_guard();

-- The public page of a trial that ended is not served, even before the daily sweep runs.
create or replace function public.najm_public_site(p_slug text)
returns table(html text, plan text) language sql stable security definer set search_path = public as $$
  select pr.html, najm_effective_plan(pf.plan, pf.plan_expires_at) from najm_projects pr join najm_profiles pf on pf.id = pr.owner
  where pr.slug = p_slug and pr.published and pr.archived_at is null
    and (pf.is_admin or najm_effective_plan(pf.plan, pf.plan_expires_at) <> 'free'
      or not exists (select 1 from najm_trials t where t.user_id = pr.owner and t.project_id = pr.id and t.until is not null and t.until <= now()))
  limit 1
$$;

-- Daily: take ended trial sites offline and tell the owner once.
create or replace function public.najm_trial_sweep(p_secret text)
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  for r in select t.user_id, t.project_id from najm_trials t where t.until is not null and t.until <= now() and t.ended_at is null loop
    if not najm_paid(r.user_id) then
      update najm_projects set published = false where id = r.project_id and published;
      perform najm_notify(r.user_id, 'trial', 'انتهت فترة التجربة المجانية', 'توقف نشر موقعك بعد انتهاء الأيام المجانية. اشترك في إحدى الباقات لتعيد نشره وتعدّله.', '/billing');
      n := n + 1;
    end if;
    update najm_trials set ended_at = now() where user_id = r.user_id;
  end loop;
  return n;
end $$;
revoke execute on function public.najm_trial_sweep(text) from public, anon, authenticated;
grant execute on function public.najm_trial_sweep(text) to anon, authenticated;

-- The owner's own trial state for the build page.
create or replace function public.najm_my_trial()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('project', project_id, 'published_at', published_at, 'until', until,
    'days', greatest(1, least(30, najm_setting_num('trial_days', 7)::int))) from najm_trials where user_id = auth.uid()),
    jsonb_build_object('days', greatest(1, least(30, najm_setting_num('trial_days', 7)::int))))
$$;
grant execute on function public.najm_my_trial() to authenticated;
