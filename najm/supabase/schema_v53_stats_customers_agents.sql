-- v53: analytics by day with a previous-period comparison, invite-only customer accounts and suspension
-- for published sites, and agent alerts (a scheduled run that did not happen, tasks left waiting).

-- ── Analytics by day (Cairo days), this period and the one before it ───
create or replace function public.najm_project_daily(p_project uuid, p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz; res jsonb;
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_agent_can(p_project)) then raise exception 'forbidden'; end if;
  since := (date_trunc('day', now() at time zone 'Africa/Cairo') - make_interval(days => 2 * d - 1)) at time zone 'Africa/Cairo';
  select jsonb_build_object(
    'days', d,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'type', type, 'n', n, 'total', total) order by day, type) from (
        select (created_at at time zone 'Africa/Cairo')::date as day, type, count(*) as n, coalesce(sum(total), 0) as total
        from najm_events where project_id = p_project and created_at >= since group by 1, 2) x), '[]'::jsonb),
    'refs', coalesce((select jsonb_agg(jsonb_build_object('host', host, 'n', n) order by n desc) from (
        select coalesce(nullif(regexp_replace(substring(data->>'ref' from '^https?://([^/:?#]+)'), '^www\.', ''), ''), '') as host, count(*) as n
        from najm_events where project_id = p_project and type = 'visit' and created_at >= now() - make_interval(days => d)
        group by 1 order by 2 desc limit 10) r), '[]'::jsonb),
    'mobile', (select count(*) from najm_events where project_id = p_project and type = 'visit' and created_at >= now() - make_interval(days => d) and jsonb_typeof(data->'w') = 'number' and (data->>'w')::numeric < 768),
    'sized', (select count(*) from najm_events where project_id = p_project and type = 'visit' and created_at >= now() - make_interval(days => d) and jsonb_typeof(data->'w') = 'number')
  ) into res;
  return res;
end $$;
revoke all on function public.najm_project_daily(uuid, int) from public, anon;
grant execute on function public.najm_project_daily(uuid, int) to authenticated;

-- ── Customer accounts: invited customers, invite-only sites, suspension ─
alter table public.najm_site_customers add column if not exists suspended_at timestamptz;
alter table public.najm_site_customers add column if not exists invited_at timestamptz;
alter table public.najm_site_accounts add column if not exists invite_only boolean not null default false;

create or replace function public.najm_site_invite_only(p_slug text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select a.invite_only from najm_site_accounts a join najm_projects p on p.id = a.project_id where p.slug = lower(p_slug) and p.published limit 1), false)
$$;
revoke all on function public.najm_site_invite_only(text) from public, anon, authenticated;

-- the owner: list, invite, suspend, invite-only switch
create or replace function public.najm_site_customers_admin(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'invite_only', coalesce((select invite_only from najm_site_accounts where project_id = p_project), false),
    'enabled', coalesce((select enabled from najm_site_accounts where project_id = p_project), false),
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone', phone, 'email', email, 'created_at', created_at,
        'last_seen_at', last_seen_at, 'suspended', suspended_at is not null, 'invited', invited_at is not null) order by id desc)
      from (select * from najm_site_customers where project_id = p_project order by id desc limit 1000) c), '[]'::jsonb));
end $$;

create or replace function public.najm_site_customer_invite(p_project uuid, p_name text, p_phone text, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text := nullif(btrim(coalesce(p_phone, '')), ''); em text := nullif(lower(btrim(coalesce(p_email, ''))), ''); c najm_site_customers;
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  if ph is null and em is null then return jsonb_build_object('error', 'target'); end if;
  if ph is not null and ph !~ '^[1-9][0-9]{7,14}$' then return jsonb_build_object('error', 'phone'); end if;
  if em is not null and em !~ '^[^\s@<>"'']{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$' then return jsonb_build_object('error', 'email'); end if;
  if (select count(*) from najm_site_customers where project_id = p_project) >= 5000 then return jsonb_build_object('error', 'limit'); end if;
  select * into c from najm_site_customers where project_id = p_project and ((ph is not null and phone = ph) or (em is not null and email = em)) limit 1;
  if c.id is not null then
    update najm_site_customers set invited_at = coalesce(invited_at, now()), suspended_at = null,
      name = coalesce(name, nullif(left(btrim(coalesce(p_name, '')), 80), '')),
      phone = coalesce(phone, case when ph is not null and not exists (select 1 from najm_site_customers where project_id = p_project and phone = ph) then ph end),
      email = coalesce(email, case when em is not null and not exists (select 1 from najm_site_customers where project_id = p_project and email = em) then em end)
    where id = c.id;
    return jsonb_build_object('ok', true, 'id', c.id, 'existing', true);
  end if;
  insert into najm_site_customers(project_id, name, phone, email, invited_at) values (p_project, nullif(left(btrim(coalesce(p_name, '')), 80), ''), ph, em, now()) returning * into c;
  return jsonb_build_object('ok', true, 'id', c.id, 'existing', false);
end $$;

create or replace function public.najm_site_customer_suspend(p_project uuid, p_id bigint, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  update najm_site_customers set suspended_at = case when p_on then coalesce(suspended_at, now()) else null end where id = p_id and project_id = p_project;
  return found;
end $$;

create or replace function public.najm_site_set_invite_only(p_project uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  insert into najm_site_accounts(project_id, invite_only) values (p_project, coalesce(p_on, false))
    on conflict (project_id) do update set invite_only = coalesce(p_on, false), updated_at = now();
  return true;
end $$;
revoke all on function public.najm_site_customers_admin(uuid) from public, anon;
revoke all on function public.najm_site_customer_invite(uuid, text, text, text) from public, anon;
revoke all on function public.najm_site_customer_suspend(uuid, bigint, boolean) from public, anon;
revoke all on function public.najm_site_set_invite_only(uuid, boolean) from public, anon;
grant execute on function public.najm_site_customers_admin(uuid) to authenticated;
grant execute on function public.najm_site_customer_invite(uuid, text, text, text) to authenticated;
grant execute on function public.najm_site_customer_suspend(uuid, bigint, boolean) to authenticated;
grant execute on function public.najm_site_set_invite_only(uuid, boolean) to authenticated;

-- sign-in honours suspension and invite-only (same bodies as before, plus those two checks)
create or replace function public.najm_site_otp_start(p_secret text, p_slug text, p_channel text, p_target text, p_code_hash text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p najm_projects; n int; rid uuid; cu najm_site_customers;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_channel not in ('wa', 'email') or coalesce(p_target, '') = '' or coalesce(p_code_hash, '') = '' then return jsonb_build_object('error', 'bad'); end if;
  if not najm_site_accounts_enabled(p_slug) then return jsonb_build_object('error', 'off'); end if;
  select * into p from najm_projects where slug = lower(p_slug) and published limit 1;
  select * into cu from najm_site_customers where project_id = p.id and ((p_channel = 'wa' and phone = p_target) or (p_channel = 'email' and email = p_target)) limit 1;
  if cu.suspended_at is not null then return jsonb_build_object('error', 'suspended'); end if;
  if cu.id is null and najm_site_invite_only(p_slug) then return jsonb_build_object('error', 'invite'); end if;
  select count(*) into n from najm_site_otp where project_id = p.id and target = p_target and created_at > now() - interval '45 seconds';
  if n > 0 then return jsonb_build_object('error', 'wait'); end if;
  select count(*) into n from najm_site_otp where project_id = p.id and target = p_target and created_at > now() - interval '1 hour';
  if n >= 5 then return jsonb_build_object('error', 'rate'); end if;
  select count(*) into n from najm_site_otp where target = p_target and created_at > now() - interval '1 hour';
  if (p_channel = 'email' and n >= 6) or n >= 10 then return jsonb_build_object('error', 'rate'); end if;
  select count(*) into n from najm_site_otp where ip = p_ip and created_at > now() - interval '1 hour';
  if n >= 12 then return jsonb_build_object('error', 'rate'); end if;
  select count(*) into n from najm_site_otp where project_id = p.id and created_at > now() - interval '1 hour';
  if n >= 300 then return jsonb_build_object('error', 'rate'); end if;
  insert into najm_site_otp (project_id, channel, target, code_hash, ip) values (p.id, p_channel, p_target, p_code_hash, left(p_ip, 80)) returning id into rid;
  return jsonb_build_object('id', rid, 'name', p.name);
end $$;

create or replace function public.najm_site_otp_verify(p_secret text, p_slug text, p_id uuid, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r najm_site_otp; pid uuid; c najm_site_customers; fresh boolean := false;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  select id into pid from najm_projects where slug = lower(p_slug) and published limit 1;
  select * into r from najm_site_otp where id = p_id and project_id = pid for update;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if r.status <> 'pending' then return jsonb_build_object('ok', false, 'error', case when r.status = 'locked' then 'locked' else 'none' end); end if;
  if r.expires_at < now() then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  if r.attempts >= 5 then update najm_site_otp set status = 'locked' where id = r.id; return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if r.code_hash <> p_code_hash then
    update najm_site_otp set attempts = attempts + 1, status = case when attempts + 1 >= 5 then 'locked' else status end where id = r.id;
    return jsonb_build_object('ok', false, 'error', case when r.attempts + 1 >= 5 then 'locked' else 'wrong' end, 'left', 4 - r.attempts);
  end if;
  update najm_site_otp set status = 'used' where id = r.id;
  if r.channel = 'wa' then select * into c from najm_site_customers where project_id = pid and phone = r.target;
  else select * into c from najm_site_customers where project_id = pid and email = r.target; end if;
  if c.suspended_at is not null then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if c.id is null then
    if najm_site_invite_only(p_slug) then return jsonb_build_object('ok', false, 'error', 'invite'); end if;
    if r.channel = 'wa' then insert into najm_site_customers (project_id, phone) values (pid, r.target) returning * into c;
    else insert into najm_site_customers (project_id, email) values (pid, r.target) returning * into c; end if;
    fresh := true;
  else
    update najm_site_customers set last_seen_at = now() where id = c.id;
  end if;
  return jsonb_build_object('ok', true, 'new', fresh, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;

create or replace function public.najm_site_password_login(p_secret text, p_slug text, p_login text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c najm_site_customers; l text := lower(btrim(coalesce(p_login, ''))); digits text := regexp_replace(coalesce(p_login, ''), '[^0-9]', '', 'g');
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return '{"error":"off"}'::jsonb; end if;
  select cu.* into c from najm_site_customers cu join najm_projects p on p.id = cu.project_id
    where p.slug = lower(p_slug) and p.published and cu.pw_hash is not null
      and (lower(cu.email) = l or (length(digits) >= 7 and regexp_replace(coalesce(cu.phone, ''), '[^0-9]', '', 'g') like '%' || right(digits, 9)))
    order by cu.id limit 1;
  if c.id is null then perform pg_sleep(0.3); return '{"error":"wrong"}'::jsonb; end if;
  if c.pw_locked_until is not null and c.pw_locked_until > now() then return '{"error":"locked"}'::jsonb; end if;
  if crypt(coalesce(p_password, ''), c.pw_hash) <> c.pw_hash then
    update najm_site_customers set pw_fails = pw_fails + 1, pw_locked_until = case when pw_fails + 1 >= 5 then now() + interval '15 minutes' else null end where id = c.id;
    return '{"error":"wrong"}'::jsonb;
  end if;
  update najm_site_customers set pw_fails = 0, pw_locked_until = null where id = c.id;
  if c.suspended_at is not null then return '{"error":"suspended"}'::jsonb; end if;
  if c.two_step then return jsonb_build_object('two_step', true, 'phone', c.phone, 'email', c.email); end if;
  update najm_site_customers set last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;

create or replace function public.najm_site_google_login(p_secret text, p_slug text, p_sub text, p_email text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p najm_projects; c najm_site_customers; e text := lower(btrim(coalesce(p_email, '')));
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if coalesce(p_sub, '') !~ '^[0-9]{5,40}$' or e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return '{"error":"bad"}'::jsonb; end if;
  if not najm_site_accounts_enabled(p_slug) then return '{"error":"off"}'::jsonb; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return '{"error":"off"}'::jsonb; end if;
  select * into c from najm_site_customers where project_id = p.id and google_sub = p_sub;
  if c.id is null then
    select * into c from najm_site_customers where project_id = p.id and lower(email) = e;
    if c.id is not null then
      if c.suspended_at is not null then return '{"error":"suspended"}'::jsonb; end if;
      update najm_site_customers set google_sub = p_sub where id = c.id returning * into c;
    else
      if najm_site_invite_only(p_slug) then return '{"error":"invite"}'::jsonb; end if;
      insert into najm_site_customers(project_id, email, name, google_sub) values (p.id, e, nullif(left(btrim(coalesce(p_name, '')), 80), ''), p_sub) returning * into c;
    end if;
  end if;
  if c.suspended_at is not null then return '{"error":"suspended"}'::jsonb; end if;
  update najm_site_customers set last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;

-- a suspended customer's open session stops working at once
create or replace function public.najm_site_customer_get(p_secret text, p_slug text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c najm_site_customers;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return null; end if;
  select cu.* into c from najm_site_customers cu join najm_projects p on p.id = cu.project_id where cu.id = p_id and p.slug = lower(p_slug) and p.published;
  if c.id is null or c.suspended_at is not null then return null; end if;
  if c.last_seen_at < now() - interval '1 hour' then update najm_site_customers set last_seen_at = now() where id = c.id; end if;
  return jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name);
end $$;

-- ── Agents: tell the owner when a scheduled run did not happen, and about tasks left waiting ─
create or replace function public.najm_agent_finish(p_secret text, p_agent bigint, p_status text, p_stars integer, p_summary text, p_tasks jsonb, p_trigger text, p_actor uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare a najm_agents; own uuid; pname text; rid bigint; t jsonb; n int := 0; cost int := greatest(0, least(coalesce(p_stars, 0), 3000));
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into a from najm_agents where id = p_agent;
  if a.id is null then return null; end if;
  select owner, name into own, pname from najm_projects where id = a.project_id;
  if p_status <> 'ok' then cost := 0; end if;
  insert into najm_agent_runs(agent_id, project_id, trigger, status, stars, summary, actor)
  values (a.id, a.project_id, coalesce(p_trigger, 'schedule'), p_status, cost, left(coalesce(p_summary, ''), 4000), p_actor) returning id into rid;
  update najm_agents set last_run_at = now() where id = a.id;
  if cost > 0 then
    update najm_profiles set credits = greatest(credits - cost, 0) where id = own;
    insert into najm_credit_log(user_id, delta, reason, actor) values (own, -cost, 'agent ' || a.id || ' ' || a.project_id, p_actor);
  end if;
  for t in select * from jsonb_array_elements(coalesce(p_tasks, '[]'::jsonb)) loop
    exit when n >= 5;
    if t->>'kind' in ('note', 'email', 'record') and length(coalesce(t->>'title', '')) > 1 then
      insert into najm_agent_tasks(agent_id, project_id, run_id, kind, title, payload) values (a.id, a.project_id, rid, t->>'kind', left(t->>'title', 160), coalesce(t->'payload', '{}'::jsonb));
      n := n + 1;
    end if;
  end loop;
  delete from najm_agent_runs where agent_id = a.id and id not in (select id from najm_agent_runs where agent_id = a.id order by id desc limit 200);
  if p_status = 'ok' and (p_trigger = 'schedule' or n > 0) then
    perform najm_notify(own, 'agent', left('تقرير ' || a.name || ' · ' || coalesce(pname, ''), 120),
      left(coalesce(p_summary, '') , 160) || case when n > 0 then ' (' || n || ' بانتظار موافقتك)' else '' end, '/p/' || a.project_id || '?tab=agents');
  elsif p_status <> 'ok' and coalesce(p_trigger, 'schedule') = 'schedule'
    and not exists (select 1 from najm_notifications where user_id = own and kind = 'agent_skip' and link = '/p/' || a.project_id || '?tab=agents' and created_at > now() - interval '20 hours') then
    perform najm_notify(own, 'agent_skip', left('لم يعمل ' || a.name || ' · ' || coalesce(pname, ''), 120), left(coalesce(p_summary, ''), 160), '/p/' || a.project_id || '?tab=agents');
  end if;
  return rid;
end $$;

-- nightly: one reminder per project for agent tasks waiting more than a day
create or replace function public.najm_agent_pending_remind(p_secret text) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  for r in
    select t.project_id, p.owner, p.name, count(*) as c from najm_agent_tasks t join najm_projects p on p.id = t.project_id
    where t.status = 'pending' and t.created_at < now() - interval '1 day' and t.created_at > now() - interval '14 days'
    group by t.project_id, p.owner, p.name
  loop
    if not exists (select 1 from najm_notifications where user_id = r.owner and kind = 'agent_pending' and link = '/p/' || r.project_id || '?tab=agents' and created_at > now() - interval '20 hours') then
      perform najm_notify(r.owner, 'agent_pending', left(r.c || ' من اقتراحات الوكلاء بانتظار موافقتك · ' || coalesce(r.name, ''), 120), 'راجعها ووافق أو ارفض من تبويب الوكلاء.', '/p/' || r.project_id || '?tab=agents');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.najm_agent_pending_remind(text) from public;
grant execute on function public.najm_agent_pending_remind(text) to anon, authenticated;
