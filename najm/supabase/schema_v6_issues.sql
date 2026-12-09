-- v6: «الإبلاغ عن خطأ»: free fix or automatic star refund for the last build/edit
create table if not exists public.najm_issues (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  body text not null,
  want text not null check (want in ('fix','refund')),
  charge_at timestamptz,
  charge int not null default 0,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
create index if not exists najm_issues_user on public.najm_issues(user_id, id desc);
create unique index if not exists najm_issues_once on public.najm_issues(project_id, charge_at, want);
alter table public.najm_issues enable row level security;
create policy najm_issues_sel on public.najm_issues for select using (user_id = auth.uid() or najm_is_admin());

create or replace function public.najm_report_issue(p_project uuid, p_body text, p_want text)
returns json language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); t timestamptz; amt int; iid bigint; n int; nm text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_want not in ('fix','refund') then raise exception 'bad want'; end if;
  if length(coalesce(trim(p_body),'')) < 3 then raise exception 'empty'; end if;
  select name into nm from najm_projects where id = p_project and owner = uid;
  if not found then raise exception 'not found'; end if;
  select max(created_at) into t from najm_credit_log
    where user_id = uid and delta < 0 and reason like '% ' || p_project::text || ' %';
  if t is null then return json_build_object('ok', false, 'error', 'NO_CHARGE'); end if;
  select -sum(delta) into amt from najm_credit_log
    where user_id = uid and delta < 0 and reason like '% ' || p_project::text || ' %' and created_at between t - interval '20 seconds' and t;
  if exists (select 1 from najm_issues where project_id = p_project and charge_at = t and want = p_want) then
    return json_build_object('ok', false, 'error', 'ALREADY');
  end if;
  if p_want = 'refund' then
    if exists (select 1 from najm_issues where project_id = p_project and charge_at = t) then
      return json_build_object('ok', false, 'error', 'ALREADY');
    end if;
    if t < now() - interval '72 hours' then return json_build_object('ok', false, 'error', 'TOO_OLD'); end if;
    select count(*) into n from najm_issues where user_id = uid and want = 'refund' and created_at > now() - interval '30 days';
    if n >= 5 then
      insert into najm_issues(user_id, project_id, body, want, charge_at, charge, status) values (uid, p_project, left(p_body, 2000), 'refund', t, amt, 'review') returning id into iid;
      perform najm_notify_admins('issue', 'طلب استرجاع نجوم بانتظار المراجعة', coalesce(nm,'') || ' · ' || amt || ' نجمة · ' || left(p_body, 120), '/admin?tab=support');
      return json_build_object('ok', true, 'status', 'review', 'id', iid, 'amount', amt);
    end if;
    update najm_profiles set credits = credits + amt where id = uid;
    insert into najm_credit_log(user_id, delta, reason) values (uid, amt, 'refund ' || p_project::text);
    insert into najm_issues(user_id, project_id, body, want, charge_at, charge, status) values (uid, p_project, left(p_body, 2000), 'refund', t, amt, 'refunded') returning id into iid;
    perform najm_notify_admins('issue', 'استرجاع نجوم تلقائي', coalesce(nm,'') || ' · ' || amt || ' نجمة · ' || left(p_body, 120), '/admin?tab=support');
    return json_build_object('ok', true, 'status', 'refunded', 'id', iid, 'amount', amt);
  end if;
  insert into najm_issues(user_id, project_id, body, want, charge_at, charge, status) values (uid, p_project, left(p_body, 2000), 'fix', t, amt, 'fix_pending') returning id into iid;
  perform najm_notify_admins('issue', 'بلاغ خطأ وإصلاح مجاني', coalesce(nm,'') || ' · ' || left(p_body, 140), '/admin?tab=support');
  return json_build_object('ok', true, 'status', 'fix_pending', 'id', iid, 'amount', amt);
end $$;
grant execute on function public.najm_report_issue(uuid, text, text) to authenticated;

-- the free fix run marks its issue done (only the owner, only once)
create or replace function public.najm_issue_claim(p_issue bigint, p_project uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare ok boolean;
begin
  with u as (
    update najm_issues set status = 'fixing' where id = p_issue and project_id = p_project and user_id = auth.uid() and want = 'fix' and status = 'fix_pending' returning 1
  ) select exists(select 1 from u) into ok;
  return ok;
end $$;
grant execute on function public.najm_issue_claim(bigint, uuid) to authenticated;

create or replace function public.najm_issue_finish(p_issue bigint, p_ok boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  update najm_issues set status = case when p_ok then 'fixed' else 'fix_pending' end where id = p_issue and user_id = auth.uid() and status = 'fixing';
end $$;
grant execute on function public.najm_issue_finish(bigint, boolean) to authenticated;

-- v7: free accounts cannot publish (preview only)
create or replace function public.najm_publish_guard() returns trigger language plpgsql security definer set search_path=public as $$
declare ok boolean;
begin
  if new.published is true and coalesce(old.published, false) is false then
    select (is_admin or (plan is not null and plan <> 'free' and (plan_expires_at is null or plan_expires_at > now()))) into ok from najm_profiles where id = new.owner;
    if not coalesce(ok, false) then raise exception 'PLAN_REQUIRED'; end if;
  end if;
  return new;
end $$;
create or replace trigger najm_publish_guard before update of published on public.najm_projects for each row execute function public.najm_publish_guard();
