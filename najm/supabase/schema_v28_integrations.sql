-- v28: integrations. Run once in the SQL editor.
-- 1. Outgoing webhooks per project (Zapier, Make, n8n, Google Sheets...), signed with a per-project secret.
-- 2. A private calendar feed (ICS) of bookings per project, by a random revocable token.
-- 3. Booking hours for the site assistant, and atomic bookings made by the assistant.
-- 4. Owner emails: report email address, and a log so each low-balance or plan-expiry email goes once per occasion.
-- No policy exposes these tables: the browser goes through the owner RPCs below, the server through the cron secret.

create table if not exists najm_integrations (
  project_id uuid primary key references najm_projects(id) on delete cascade,
  owner uuid not null,
  hook_secret text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  ics_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  report_email boolean not null default true,
  booking jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table najm_integrations enable row level security;

create table if not exists najm_hooks (
  id bigint generated always as identity primary key,
  project_id uuid not null references najm_projects(id) on delete cascade,
  url text not null check (url ~ '^https://' and length(url) <= 500),
  last_status int,
  last_error text,
  last_at timestamptz,
  created_at timestamptz not null default now(),
  unique (project_id, url)
);
create index if not exists najm_hooks_project on najm_hooks(project_id);
alter table najm_hooks enable row level security;

create table if not exists najm_mail_log (
  user_id uuid not null,
  kind text not null,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);
alter table najm_mail_log enable row level security;

-- Internal: the integrations row of a project, created on first use.
create or replace function najm_integ_row(p_project uuid)
returns najm_integrations language plpgsql security definer set search_path = public as $$
declare r najm_integrations;
begin
  select * into r from najm_integrations where project_id = p_project;
  if r.project_id is null then
    insert into najm_integrations(project_id, owner) select id, owner from najm_projects where id = p_project
    on conflict (project_id) do nothing;
    select * into r from najm_integrations where project_id = p_project;
  end if;
  return r;
end $$;
revoke all on function najm_integ_row(uuid) from public, anon, authenticated;

-- Owner: everything the Integrations tab shows.
create or replace function najm_integrations_get(p_project uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r najm_integrations;
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  r := najm_integ_row(p_project);
  return jsonb_build_object('hook_secret', r.hook_secret, 'ics_token', r.ics_token, 'report_email', r.report_email, 'booking', r.booking,
    'hooks', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'url', h.url, 'last_status', h.last_status, 'last_error', h.last_error, 'last_at', h.last_at) order by h.id)
      from najm_hooks h where h.project_id = p_project), '[]'::jsonb));
end $$;

-- Owner: settings. A null argument keeps what is saved.
create or replace function najm_integrations_save(p_project uuid, p_report_email boolean, p_booking jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  if p_booking is not null and (jsonb_typeof(p_booking) <> 'object' or pg_column_size(p_booking) > 4000) then raise exception 'bad booking'; end if;
  perform najm_integ_row(p_project);
  update najm_integrations set report_email = coalesce(p_report_email, report_email), booking = coalesce(p_booking, booking), updated_at = now()
  where project_id = p_project;
  return najm_integrations_get(p_project);
end $$;

-- Owner: a new signing secret or a new calendar link. The old one stops working at once.
create or replace function najm_integrations_rotate(p_project uuid, p_what text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  perform najm_integ_row(p_project);
  if p_what = 'secret' then update najm_integrations set hook_secret = encode(extensions.gen_random_bytes(24), 'hex'), updated_at = now() where project_id = p_project;
  elsif p_what = 'ics' then update najm_integrations set ics_token = encode(extensions.gen_random_bytes(24), 'hex'), updated_at = now() where project_id = p_project;
  else raise exception 'bad target'; end if;
  return najm_integrations_get(p_project);
end $$;

create or replace function najm_hook_add(p_project uuid, p_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u text := trim(coalesce(p_url, ''));
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  if u !~ '^https://[^\s/?#@]+\.[^\s/?#@]+' or length(u) > 500 then raise exception 'BAD_URL'; end if;
  if (select count(*) from najm_hooks where project_id = p_project) >= 5 then raise exception 'LIMIT'; end if;
  perform najm_integ_row(p_project);
  insert into najm_hooks(project_id, url) values (p_project, u) on conflict (project_id, url) do nothing;
  return najm_integrations_get(p_project);
end $$;

create or replace function najm_hook_remove(p_project uuid, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  delete from najm_hooks where id = p_id and project_id = p_project;
  return najm_integrations_get(p_project);
end $$;

revoke all on function najm_integrations_get(uuid) from public, anon;
grant execute on function najm_integrations_get(uuid) to authenticated;
revoke all on function najm_integrations_save(uuid, boolean, jsonb) from public, anon;
grant execute on function najm_integrations_save(uuid, boolean, jsonb) to authenticated;
revoke all on function najm_integrations_rotate(uuid, text) from public, anon;
grant execute on function najm_integrations_rotate(uuid, text) to authenticated;
revoke all on function najm_hook_add(uuid, text) from public, anon;
grant execute on function najm_hook_add(uuid, text) to authenticated;
revoke all on function najm_hook_remove(uuid, bigint) from public, anon;
grant execute on function najm_hook_remove(uuid, bigint) to authenticated;

-- Server: where to deliver an event of a published site, by slug or by project id (test sends work before publishing).
create or replace function najm_hook_targets(p_secret text, p_slug text, p_project uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p najm_projects; s text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_project is not null then select * into p from najm_projects where id = p_project;
  else select * into p from najm_projects where slug = lower(p_slug) and published; end if;
  if p.id is null then return null; end if;
  select hook_secret into s from najm_integrations where project_id = p.id;
  if s is null then return null; end if;
  return jsonb_build_object('project', jsonb_build_object('id', p.id, 'name', p.name, 'slug', p.slug), 'secret', s,
    'hooks', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'url', h.url) order by h.id) from najm_hooks h where h.project_id = p.id), '[]'::jsonb));
end $$;

create or replace function najm_hook_result(p_secret text, p_id bigint, p_status int, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_hooks set last_status = p_status, last_error = left(p_error, 200), last_at = now() where id = p_id;
end $$;

-- Public by token: the bookings of one project for a calendar app. The token is random and revocable.
create or replace function najm_ics_feed(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r najm_integrations; p najm_projects;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into r from najm_integrations where ics_token = p_token;
  if r.project_id is null then return null; end if;
  select * into p from najm_projects where id = r.project_id;
  return jsonb_build_object('name', p.name, 'address', p.memory->>'address', 'slot', r.booking->>'slot',
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'data', e.data, 'status', e.status, 'created_at', e.created_at) order by e.id desc)
      from (select * from najm_events where project_id = p.id and type = 'booking' and created_at > now() - interval '180 days' order by id desc limit 1000) e), '[]'::jsonb));
end $$;
grant execute on function najm_ics_feed(text) to anon, authenticated;

-- Public by slug: what the site assistant needs to offer free times. Only dates and times leave, never names or phones.
create or replace function najm_booking_ctx(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p najm_projects; b jsonb;
begin
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null then return null; end if;
  select booking into b from najm_integrations where project_id = p.id;
  return jsonb_build_object('booking', coalesce(b, '{}'::jsonb),
    'taken', coalesce((select jsonb_agg(jsonb_build_object('date', e.d, 'time', e.t)) from (
      select x.data->>'date' d, x.data->>'time' t from najm_events x where x.project_id = p.id and x.type = 'booking' and coalesce(x.status, '') not in ('cancelled', 'canceled')
        and x.created_at > now() - interval '120 days' and x.data->>'date' is not null order by x.id desc limit 3000) e), '[]'::jsonb));
end $$;
grant execute on function najm_booking_ctx(text) to anon, authenticated;

-- Server: a booking made by the site assistant. Locked per project so two visitors cannot take the last place
-- of the same slot at once. Returns 'ok', 'full', 'busy' (too many assistant bookings this hour) or 'none'.
create or replace function najm_agent_book(p_secret text, p_slug text, p_date text, p_time text, p_capacity int, p_data jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare p najm_projects; n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' or p_time !~ '^\d{2}:\d{2}$' or pg_column_size(p_data) > 4000 then raise exception 'bad input'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null then return 'none'; end if;
  perform pg_advisory_xact_lock(hashtext('najm_book:' || p.id::text));
  if (select count(*) from najm_events where project_id = p.id and type = 'booking' and data->>'source' = 'assistant' and created_at > now() - interval '1 hour') >= 20 then return 'busy'; end if;
  select count(*) into n from najm_events where project_id = p.id and type = 'booking' and coalesce(status, '') not in ('cancelled', 'canceled')
    and data->>'date' = p_date and data->>'time' = p_time;
  if n >= greatest(coalesce(p_capacity, 1), 1) then return 'full'; end if;
  insert into najm_events(project_id, owner, type, data, total)
  values (p.id, p.owner, 'booking', coalesce(p_data, '{}'::jsonb) || jsonb_build_object('date', p_date, 'time', p_time, 'source', 'assistant'), null);
  return 'ok';
end $$;

-- Server: owners whose reports go by email (published, nightly report on, email not turned off for that project).
create or replace function najm_cron_report_emails(p_secret text)
returns table(project_id uuid, email text, full_name text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return query select p.id, u.email::text, pr.full_name
    from najm_projects p join auth.users u on u.id = p.owner join najm_profiles pr on pr.id = p.owner
    left join najm_integrations i on i.project_id = p.id
    where p.published and p.report_enabled and coalesce(i.report_email, true) and u.email is not null and not coalesce(pr.suspended, false);
end $$;

-- Server: account emails that are due today. Low balance re-arms once the stars are back at the threshold or above.
create or replace function najm_cron_mail_due(p_secret text, p_low int)
returns table(user_id uuid, email text, full_name text, kind text, key text, credits int, plan text, plan_expires_at timestamptz)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  delete from najm_mail_log l using najm_profiles pr where l.kind = 'low' and pr.id = l.user_id and pr.credits >= p_low;
  return query
    select pr.id, u.email::text, pr.full_name, 'low'::text, 'low'::text, pr.credits, pr.plan, pr.plan_expires_at
    from najm_profiles pr join auth.users u on u.id = pr.id
    where najm_effective_plan(pr.plan, pr.plan_expires_at) <> 'free' and pr.credits < p_low and u.email is not null and not coalesce(pr.suspended, false)
      and not exists (select 1 from najm_mail_log l where l.user_id = pr.id and l.kind = 'low')
    union all
    select pr.id, u.email::text, pr.full_name, 'expiry'::text, to_char(pr.plan_expires_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'), pr.credits, pr.plan, pr.plan_expires_at
    from najm_profiles pr join auth.users u on u.id = pr.id
    where pr.plan <> 'free' and pr.plan_expires_at is not null and pr.plan_expires_at > now() and pr.plan_expires_at < now() + interval '3 days'
      and coalesce(pr.paddle_status, '') <> 'active' and u.email is not null and not coalesce(pr.suspended, false)
      and not exists (select 1 from najm_mail_log l where l.user_id = pr.id and l.kind = 'expiry' and l.key = to_char(pr.plan_expires_at at time zone 'Africa/Cairo', 'YYYY-MM-DD'));
end $$;

-- Server: claim an email before sending (true when this occasion was not sent yet), release it if sending failed.
create or replace function najm_mail_claim(p_secret text, p_user uuid, p_kind text, p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  insert into najm_mail_log(user_id, kind, key) values (p_user, p_kind, p_key) on conflict do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function najm_mail_release(p_secret text, p_user uuid, p_kind text, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  delete from najm_mail_log where user_id = p_user and kind = p_kind and key = p_key;
end $$;

-- Server: the order event a paid online payment created, for the webhooks (same fields the hub shows).
create or replace function najm_pay_event(p_secret text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o najm_pay_orders; e najm_events;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref;
  if o.id is null then return null; end if;
  select * into e from najm_events where project_id = o.project_id and type = 'order' and data->>'ref' = p_ref order by id desc limit 1;
  if e.id is null then return null; end if;
  return jsonb_build_object('data', e.data, 'total', e.total);
end $$;
