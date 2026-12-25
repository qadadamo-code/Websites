-- v37 (11 Dec 2026): status history. Each health check is kept (at most one sample every 4 minutes), a service that
-- fails two checks in a row opens an incident by itself and tells the admins, and it closes itself when the service
-- answers again. Admins can open, update and close incidents by hand too.

create table if not exists public.najm_uptime (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  checks jsonb not null
);
create index if not exists najm_uptime_at on public.najm_uptime(at desc);
alter table public.najm_uptime enable row level security;

create table if not exists public.najm_incidents (
  id bigint generated always as identity primary key,
  title text not null,
  component text,
  impact text not null default 'minor' check (impact in ('minor', 'major')),
  status text not null default 'investigating' check (status in ('investigating', 'identified', 'monitoring', 'resolved')),
  auto boolean not null default false,
  updates jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists najm_incidents_started on public.najm_incidents(started_at desc);
alter table public.najm_incidents enable row level security;

create or replace function public.najm_status_record(p_secret text, p_checks jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare prev jsonb; c jsonb; was_ok boolean; inc bigint; names jsonb := '{"db":"قاعدة البيانات","auth":"تسجيل الدخول","storage":"الملفات والصور","ai":"نماذج الذكاء الاصطناعي"}';
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if exists (select 1 from najm_uptime where at > now() - interval '4 minutes') then return false; end if;
  select checks into prev from najm_uptime order by id desc limit 1;
  insert into najm_uptime(checks) values (p_checks);
  delete from najm_uptime where at < now() - interval '90 days';
  for c in select * from jsonb_array_elements(p_checks) loop
    select (x->>'ok')::boolean into was_ok from jsonb_array_elements(coalesce(prev, '[]'::jsonb)) x where x->>'id' = c->>'id';
    select id into inc from najm_incidents where component = c->>'id' and auto and status <> 'resolved' order by id desc limit 1;
    if (c->>'ok')::boolean = false and was_ok = false and inc is null then
      insert into najm_incidents(title, component, impact, auto, updates) values (
        'تعطل في ' || coalesce(names->>(c->>'id'), c->>'id'), c->>'id', case when c->>'id' in ('db', 'auth') then 'major' else 'minor' end, true,
        jsonb_build_array(jsonb_build_object('at', now(), 'status', 'investigating', 'note', 'فشل فحصان متتاليان، والفريق يتحقق.')));
      perform najm_notify(id, 'incident', left('تعطل في ' || coalesce(names->>(c->>'id'), c->>'id'), 120), 'فتحنا حادثة على صفحة الحالة تلقائياً.', '/status') from najm_profiles where is_admin;
    elsif (c->>'ok')::boolean = true and inc is not null then
      update najm_incidents set status = 'resolved', resolved_at = now(),
        updates = updates || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'resolved', 'note', 'عادت الخدمة للعمل.')) where id = inc;
    end if;
    was_ok := null; inc := null;
  end loop;
  return true;
end $$;
revoke execute on function public.najm_status_record(text, jsonb) from public;
grant execute on function public.najm_status_record(text, jsonb) to anon, authenticated;

-- Public: daily availability for the last 30 days per service, open incidents and the last 90 days of closed ones.
create or replace function public.najm_status_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(d order by d->>'day') from (
      select jsonb_build_object('day', to_char(at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), 'id', x->>'id',
        'samples', count(*), 'ok', count(*) filter (where (x->>'ok')::boolean)) d
      from najm_uptime, jsonb_array_elements(checks) x where at > now() - interval '30 days'
      group by to_char(at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), x->>'id') q), '[]'::jsonb),
    'open', coalesce((select jsonb_agg(to_jsonb(i) order by i.started_at desc) from najm_incidents i where i.status <> 'resolved'), '[]'::jsonb),
    'past', coalesce((select jsonb_agg(to_jsonb(i) order by i.started_at desc) from (select * from najm_incidents where status = 'resolved' and started_at > now() - interval '90 days' order by started_at desc limit 20) i), '[]'::jsonb),
    'since', (select min(at) from najm_uptime)
  )
$$;
grant execute on function public.najm_status_public() to anon, authenticated;

-- Admin (support and above): open or update an incident. A status of resolved closes it.
create or replace function public.najm_admin_incident(p_id bigint, p_title text, p_component text, p_impact text, p_status text, p_note text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint := p_id;
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  if p_status not in ('investigating', 'identified', 'monitoring', 'resolved') or coalesce(p_impact, 'minor') not in ('minor', 'major') then raise exception 'bad value'; end if;
  if v is null then
    insert into najm_incidents(title, component, impact, status, updates, resolved_at)
    values (left(p_title, 140), nullif(left(coalesce(p_component, ''), 20), ''), coalesce(p_impact, 'minor'), p_status,
      jsonb_build_array(jsonb_build_object('at', now(), 'status', p_status, 'note', left(coalesce(p_note, ''), 600))), case when p_status = 'resolved' then now() end)
    returning id into v;
  else
    update najm_incidents set title = coalesce(nullif(left(p_title, 140), ''), title), impact = coalesce(p_impact, impact), status = p_status,
      resolved_at = case when p_status = 'resolved' then coalesce(resolved_at, now()) else null end,
      updates = updates || jsonb_build_array(jsonb_build_object('at', now(), 'status', p_status, 'note', left(coalesce(p_note, ''), 600)))
    where id = v;
  end if;
  insert into najm_admin_log(action, target, detail) values ('incident', v::text, left(p_status || ': ' || coalesce(p_note, ''), 300));
  return v;
end $$;
revoke execute on function public.najm_admin_incident(bigint, text, text, text, text, text) from public, anon;
grant execute on function public.najm_admin_incident(bigint, text, text, text, text, text) to authenticated;
