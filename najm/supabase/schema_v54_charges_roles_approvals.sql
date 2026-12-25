-- v54: stars charged once per request (with server-side refunds), two more team roles (data, analyst),
-- automation steps that ask AI or wait for the owner's approval.

-- ── Stars: one charge per request key ───────────────────────────────────
create table if not exists public.najm_charges (
  id bigserial primary key,
  user_id uuid not null,
  payer uuid not null,
  project_id uuid references public.najm_projects(id) on delete set null,
  key text not null,
  cost int not null,
  reason text,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, key)
);
create index if not exists najm_charges_payer on public.najm_charges(payer, created_at desc);
alter table public.najm_charges enable row level security;
drop policy if exists najm_charges_sel on public.najm_charges;
create policy najm_charges_sel on public.najm_charges for select using (payer = auth.uid() or user_id = auth.uid() or najm_is_admin());
revoke insert, update, delete on public.najm_charges from anon, authenticated;

-- The signed-in user spends stars for a request. The same key is charged only once (a retry, a second tap, or a stop
-- that arrives as the work finishes), and the whole cost is charged in one transaction or not at all.
create or replace function public.najm_charge(p_project uuid, p_cost int, p_reason text, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); own uuid; payer uuid; cid bigint; left_ int; c int;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if coalesce(p_key, '') !~ '^[A-Za-z0-9:_.-]{8,100}$' then raise exception 'bad key'; end if;
  if p_cost is null or p_cost < 0 or p_cost > 30000 then raise exception 'bad cost'; end if;
  if p_cost = 0 then return jsonb_build_object('ok', true, 'charged', 0); end if;
  if p_project is null then payer := uid;
  else
    select owner into own from najm_projects where id = p_project;
    if own is null then raise exception 'forbidden'; end if;
    if own = uid then payer := uid; elsif najm_member_edits(p_project) then payer := own; else raise exception 'forbidden'; end if;
  end if;
  insert into najm_charges(user_id, payer, project_id, key, cost, reason) values (uid, payer, p_project, p_key, p_cost, left(p_reason, 200))
    on conflict (user_id, key) do nothing returning id into cid;
  if cid is null then return jsonb_build_object('ok', true, 'dup', true, 'charged', 0); end if;
  left_ := p_cost;
  while left_ > 0 loop
    c := least(left_, 3000);
    if payer = uid then perform najm_consume(c, p_reason); else perform najm_consume_for(p_project, c, p_reason); end if;
    left_ := left_ - c;
  end loop;
  delete from najm_charges where user_id = uid and created_at < now() - interval '90 days';
  return jsonb_build_object('ok', true, 'charged', p_cost, 'id', cid);
end $$;
revoke all on function public.najm_charge(uuid, int, text, text) from public, anon;
grant execute on function public.najm_charge(uuid, int, text, text) to authenticated;

-- The server gives the stars back when the work it charged for then failed (only within an hour, only once).
create or replace function public.najm_charge_refund(p_secret text, p_user uuid, p_key text, p_why text) returns int
language plpgsql security definer set search_path = public as $$
declare ch najm_charges;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into ch from najm_charges where user_id = p_user and key = p_key for update;
  if ch.id is null or ch.refunded_at is not null or ch.created_at < now() - interval '1 hour' then return 0; end if;
  update najm_charges set refunded_at = now() where id = ch.id;
  update najm_profiles set credits = credits + ch.cost where id = ch.payer;
  insert into najm_credit_log(user_id, delta, reason) values (ch.payer, ch.cost, left('refund ' || coalesce(p_why, '') || ' ' || coalesce(ch.reason, ''), 200));
  return ch.cost;
end $$;
revoke all on function public.najm_charge_refund(text, uuid, text, text) from public;
grant execute on function public.najm_charge_refund(text, uuid, text, text) to anon, authenticated;

-- An automation step that uses AI is paid from the owner's stars, once per run and step.
create or replace function public.najm_flow_charge(p_secret text, p_project uuid, p_cost int, p_key text, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
declare own uuid; pf najm_profiles; cid bigint;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_cost is null or p_cost <= 0 or p_cost > 500 or coalesce(p_key, '') !~ '^[A-Za-z0-9:_.-]{8,160}$' then raise exception 'bad input'; end if;
  select owner into own from najm_projects where id = p_project;
  if own is null then return false; end if;
  if exists (select 1 from najm_charges where user_id = own and key = p_key) then return true; end if;
  select * into pf from najm_profiles where id = own for update;
  if pf.id is null or pf.credits < p_cost or (coalesce(pf.plan, 'free') <> 'free' and pf.plan_expires_at is not null and pf.plan_expires_at < now()) then return false; end if;
  insert into najm_charges(user_id, payer, project_id, key, cost, reason) values (own, own, p_project, p_key, p_cost, left(p_reason, 200))
    on conflict (user_id, key) do nothing returning id into cid;
  if cid is null then return true; end if;
  update najm_profiles set credits = credits - p_cost where id = own;
  insert into najm_credit_log(user_id, delta, reason) values (own, -p_cost, left(p_reason, 200));
  return true;
end $$;
revoke all on function public.najm_flow_charge(text, uuid, int, text, text) from public;
grant execute on function public.najm_flow_charge(text, uuid, int, text, text) to anon, authenticated;

-- ── Team roles: data (manages the data tables) and analyst (reads the analytics) ─
alter table public.najm_members drop constraint if exists najm_members_role_chk;
alter table public.najm_members add constraint najm_members_role_chk check (role in ('editor', 'orders', 'viewer', 'data', 'analyst'));

create or replace function public.najm_invite_member(p_project uuid, p_email text, p_role text default 'editor')
returns text language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); r text := coalesce(p_role, 'editor'); pr najm_projects; pf najm_profiles; n int; target uuid;
begin
  select * into pr from najm_projects where id = p_project and owner = auth.uid();
  if pr.id is null then raise exception 'NOT_FOUND'; end if;
  if r not in ('editor', 'orders', 'viewer', 'data', 'analyst') then raise exception 'BAD_ROLE'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'BAD_EMAIL'; end if;
  if e = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'SELF'; end if;
  select * into pf from najm_profiles where id = auth.uid();
  if not (pf.is_admin or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  select count(*) into n from najm_members where project_id = p_project;
  if n >= 5 and not exists(select 1 from najm_members where project_id = p_project and email = e) then raise exception 'LIMIT'; end if;
  insert into najm_members(project_id, owner, email, role) values (p_project, auth.uid(), e, r)
    on conflict (project_id, email) do update set role = excluded.role;
  select id into target from auth.users where lower(email) = e limit 1;
  if target is not null then
    perform najm_notify(target, 'info', 'دعوة إلى مشروع',
      'أُضفت عضواً في مشروع «' || pr.name || '» ' || case r when 'orders' then 'لمتابعة الطلبات والحجوزات.' when 'viewer' then 'للاطلاع على المشروع.'
        when 'data' then 'لإدارة جداول البيانات.' when 'analyst' then 'للاطلاع على التحليلات.' else 'لتعديله في المنشئ.' end || ' تجده ضمن مشاريعك.',
      case r when 'orders' then '/p/' || p_project || '/orders' when 'viewer' then '/p/' || p_project || '/view'
        when 'data' then '/p/' || p_project || '/data' when 'analyst' then '/p/' || p_project || '/insights' else '/build/' || p_project end);
    return 'notified';
  end if;
  return 'pending';
end $$;
revoke all on function public.najm_invite_member(uuid, text, text) from public, anon;
grant execute on function public.najm_invite_member(uuid, text, text) to authenticated;

create or replace function public.najm_set_member_role(p_member bigint, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role not in ('editor', 'orders', 'viewer', 'data', 'analyst') then raise exception 'BAD_ROLE'; end if;
  update najm_members set role = p_role where id = p_member and owner = auth.uid() and najm_owns(project_id);
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;
revoke all on function public.najm_set_member_role(bigint, text) from public, anon;
grant execute on function public.najm_set_member_role(bigint, text) to authenticated;

-- data members read and change the project's rows and table fields (not the site, not the backups)
drop policy if exists najm_records_member_data on public.najm_records;
create policy najm_records_member_data on public.najm_records for all
  using (najm_member_role(project_id) = 'data') with check (najm_member_role(project_id) = 'data');
drop policy if exists najm_collections_write on public.najm_collections;
create policy najm_collections_write on public.najm_collections for all
  using (najm_owns(project_id) or najm_member_edits(project_id) or najm_member_role(project_id) = 'data')
  with check (najm_owns(project_id) or najm_member_edits(project_id) or najm_member_role(project_id) = 'data');
create or replace function public.najm_collection_check(p_project uuid, p_name text, p_fields jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f jsonb; k text; typ text; n int; total int; res jsonb := '[]'::jsonb; opts jsonb; refc text;
begin
  if not (najm_owns(p_project) or najm_member_edits(p_project) or najm_member_role(p_project) = 'data' or najm_is_admin()) then raise exception 'forbidden'; end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) > 60 then raise exception 'bad_fields'; end if;
  select count(*) into total from najm_records where project_id = p_project and collection = p_name;
  for f in select value from jsonb_array_elements(p_fields) loop
    k := f->>'key'; typ := coalesce(f->>'type', 'text');
    if k is null or k = '' then continue; end if;
    if coalesce((f->>'required')::boolean, false) then
      select count(*) into n from najm_records where project_id = p_project and collection = p_name and nullif(btrim(coalesce(data->>k, '')), '') is null;
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'required', 'count', n); end if;
    end if;
    if typ in ('number', 'date', 'bool', 'email', 'phone', 'url') then
      select count(*) into n from najm_records r, lateral (select nullif(btrim(coalesce(r.data->>k, '')), '') v) x
      where r.project_id = p_project and r.collection = p_name and x.v is not null and (
        (typ = 'number' and x.v !~ '^-?[0-9]+(\.[0-9]+)?$') or
        (typ = 'date' and x.v !~ '^\d{4}-\d{2}-\d{2}') or
        (typ = 'bool' and lower(x.v) not in ('true', 'false', '1', '0', 'yes', 'no', 'نعم', 'لا')) or
        (typ = 'email' and x.v !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') or
        (typ = 'phone' and regexp_replace(x.v, '[^0-9]', '', 'g') !~ '^[0-9]{7,15}$') or
        (typ = 'url' and x.v !~* '^https?://'));
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', typ, 'count', n); end if;
    end if;
    opts := f->'options';
    if typ = 'select' and jsonb_typeof(opts) = 'array' and jsonb_array_length(opts) > 0 then
      select count(*) into n from najm_records r where r.project_id = p_project and r.collection = p_name
        and nullif(btrim(coalesce(r.data->>k, '')), '') is not null and not (opts ? btrim(r.data->>k));
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'option', 'count', n); end if;
    end if;
    refc := coalesce(f->>'ref', '');
    if typ = 'ref' and refc <> '' then
      select count(*) into n from najm_records r where r.project_id = p_project and r.collection = p_name
        and nullif(btrim(coalesce(r.data->>k, '')), '') is not null
        and not exists (select 1 from najm_records t where t.project_id = p_project and t.collection = refc and t.id::text = btrim(r.data->>k));
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'ref', 'count', n); end if;
    end if;
    if coalesce((f->>'unique')::boolean, false) then
      select coalesce(sum(c), 0) into n from (
        select count(*) c from najm_records where project_id = p_project and collection = p_name and nullif(btrim(coalesce(data->>k, '')), '') is not null
        group by lower(btrim(data->>k)) having count(*) > 1) d;
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'unique', 'count', n); end if;
    end if;
  end loop;
  return jsonb_build_object('total', total, 'problems', res);
end $$;
revoke execute on function public.najm_collection_check(uuid, text, jsonb) from public, anon;
grant execute on function public.najm_collection_check(uuid, text, jsonb) to authenticated;

-- analyst members read every event (visits, orders, bookings, messages) and the analytics, and change nothing
drop policy if exists najm_events_analyst_sel on public.najm_events;
create policy najm_events_analyst_sel on public.najm_events for select using (najm_member_role(project_id) = 'analyst');
create or replace function public.najm_project_daily(p_project uuid, p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz; res jsonb;
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_agent_can(p_project) or najm_member_role(p_project) = 'analyst') then raise exception 'forbidden'; end if;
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

-- ── Automations: a step that waits for the owner's approval ───────────
alter table public.najm_flow_waits add column if not exists approval text;
alter table public.najm_flow_waits add column if not exists approved boolean not null default false;

create or replace function public.najm_flow_approval_add(p_secret text, p_flow bigint, p_kind text, p_key text, p_data jsonb, p_from int, p_title text) returns bigint
language plpgsql security definer set search_path = public as $$
declare pid uuid; fname text; v bigint;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select project_id, name into pid, fname from najm_flows where id = p_flow;
  if pid is null then return null; end if;
  if (select count(*) from najm_flow_waits where project_id = pid) >= 2000 then return null; end if;
  insert into najm_flow_waits(flow_id, project_id, kind, run_key, data, from_index, due_at, approval)
    values (p_flow, pid, left(p_kind, 20), nullif(left(p_key, 300), ''),
      case when pg_column_size(p_data) > 20000 then '{}'::jsonb else coalesce(p_data, '{}'::jsonb) end,
      p_from, now() + interval '7 days', coalesce(nullif(left(btrim(coalesce(p_title, '')), 160), ''), 'موافقة'))
    returning id into v;
  insert into najm_notifications(user_id, kind, title, body, link)
    select owner, 'flow', left('أتمتة تنتظر موافقتك · ' || coalesce(fname, ''), 120), left(coalesce(nullif(btrim(p_title), ''), 'وافق أو ارفض من تبويب الأتمتة.'), 1000), '/p/' || id::text || '?tab=flows'
    from najm_projects where id = pid;
  return v;
end $$;
revoke all on function public.najm_flow_approval_add(text, bigint, text, text, jsonb, int, text) from public;
grant execute on function public.najm_flow_approval_add(text, bigint, text, text, jsonb, int, text) to anon, authenticated;

-- waits that are due; an approval is due only once approved, and one left unanswered for 7 days is dropped
create or replace function public.najm_flow_waits_take(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  delete from najm_flow_waits where approval is not null and not approved and due_at <= now();
  with due as (
    select id from najm_flow_waits
    where due_at <= now() and (approval is null or approved) and (taken_at is null or taken_at < now() - interval '15 minutes')
    order by due_at limit 25 for update skip locked
  ), upd as (
    update najm_flow_waits w set taken_at = now() from due where w.id = due.id
    returning w.id, w.flow_id, w.project_id, w.kind, w.run_key, w.data, w.from_index, w.approval
  )
  select coalesce(jsonb_agg(to_jsonb(upd)), '[]'::jsonb) into res from upd;
  return res;
end $$;

create or replace function public.najm_flow_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_flow_waits where due_at <= now() and (taken_at is null or taken_at < now() - interval '15 minutes')) then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/flows', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_flow_tick() from public, anon, authenticated;

-- the owner (or an editor) sees what waits for approval and answers it
create or replace function public.najm_flow_approvals(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_member_edits(p_project)) then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'flow', f.name, 'title', w.approval, 'created_at', w.created_at, 'expires_at', w.due_at,
      'data', jsonb_strip_nulls(jsonb_build_object('name', w.data->'name', 'phone', w.data->'phone', 'total', w.data->'total', 'service', w.data->'service', 'date', w.data->'date', 'ai', left(w.data->>'ai', 400))))
      order by w.id desc)
    from najm_flow_waits w join najm_flows f on f.id = w.flow_id
    where w.project_id = p_project and w.approval is not null and not w.approved and w.due_at > now()), '[]'::jsonb);
end $$;
create or replace function public.najm_flow_approve(p_id bigint, p_ok boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare w najm_flow_waits;
begin
  select * into w from najm_flow_waits where id = p_id for update;
  if w.id is null or w.approval is null or w.approved or w.due_at <= now() then return false; end if;
  if auth.uid() is null or not (najm_owns(w.project_id) or najm_member_edits(w.project_id)) then raise exception 'forbidden'; end if;
  if coalesce(p_ok, false) then update najm_flow_waits set approved = true, due_at = now(), taken_at = null where id = p_id;
  else delete from najm_flow_waits where id = p_id; end if;
  return true;
end $$;
revoke all on function public.najm_flow_approvals(uuid) from public, anon;
revoke all on function public.najm_flow_approve(bigint, boolean) from public, anon;
grant execute on function public.najm_flow_approvals(uuid) to authenticated;
grant execute on function public.najm_flow_approve(bigint, boolean) to authenticated;
