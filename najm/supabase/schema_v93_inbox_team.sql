-- v93: conversations service, team side. Additive only: distribution of handed-over conversations, late-answer alerts,
-- a record of who did what, and the service report.

alter table public.najm_inbox_settings add column if not exists route text not null default 'none';
alter table public.najm_inbox_settings add column if not exists alert_mins integer not null default 0;
alter table public.najm_inbox_settings add column if not exists rr_last text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'najm_inbox_settings_route_chk') then
    alter table public.najm_inbox_settings add constraint najm_inbox_settings_route_chk check (route in ('none', 'round_robin'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'najm_inbox_settings_alert_chk') then
    alter table public.najm_inbox_settings add constraint najm_inbox_settings_alert_chk check (alert_mins between 0 and 1440);
  end if;
end $$;
alter table public.najm_inbox_convs add column if not exists alerted_at timestamptz;

create table if not exists public.najm_inbox_audit (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  conv_id uuid not null references public.najm_inbox_convs(id) on delete cascade,
  actor text not null default '',
  action text not null check (action in ('mode', 'assign', 'status')),
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists najm_inbox_audit_project on public.najm_inbox_audit(project_id, created_at desc);
create index if not exists najm_inbox_audit_conv on public.najm_inbox_audit(conv_id, id);
alter table public.najm_inbox_audit enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_audit' and policyname = 'najm_inbox_audit_read') then
    create policy najm_inbox_audit_read on public.najm_inbox_audit for select to authenticated using (najm_inbox_can(project_id));
  end if;
end $$;
revoke all on public.najm_inbox_audit from anon;

-- Who may answer in a project: the owner, then invited editors and order staff, in a fixed order.
create or replace function public.najm_inbox_team_emails(p_project uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(e order by o, e), '{}') from (
    select lower(u.email) e, 0 o from najm_projects p join auth.users u on u.id = p.owner where p.id = p_project and coalesce(u.email, '') <> ''
    union
    select lower(m.email), 1 from najm_members m where m.project_id = p_project and m.role in ('editor', 'orders') and coalesce(m.email, '') <> ''
      and lower(m.email) not in (select lower(u.email) from najm_projects p join auth.users u on u.id = p.owner where p.id = p_project)
  ) t
$$;
revoke all on function public.najm_inbox_team_emails(uuid) from public, anon, authenticated;

-- Every change of who answers, who owns the conversation and whether it is open is recorded; a conversation handed to
-- the team with nobody on it goes to the next team member in turn when the owner chose that.
create or replace function public.najm_inbox_conv_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor text := lower(coalesce(auth.jwt() ->> 'email', '')); st record; team text[]; n int; nxt text;
begin
  if new.mode = 'human' and old.mode = 'ai' and new.assignee = '' then
    select route, rr_last into st from najm_inbox_settings where project_id = new.project_id;
    if st.route = 'round_robin' then
      team := najm_inbox_team_emails(new.project_id); n := coalesce(array_length(team, 1), 0);
      if n > 0 then
        nxt := team[(coalesce(array_position(team, st.rr_last), 0) % n) + 1];
        new.assignee := nxt;
        update najm_inbox_settings set rr_last = nxt where project_id = new.project_id;
      end if;
    end if;
  end if;
  if new.waiting_since is null or new.waiting_since is distinct from old.waiting_since then new.alerted_at := null; end if;
  if new.mode is distinct from old.mode then insert into najm_inbox_audit(project_id, conv_id, actor, action, detail) values (new.project_id, new.id, actor, 'mode', new.mode); end if;
  if new.assignee is distinct from old.assignee then insert into najm_inbox_audit(project_id, conv_id, actor, action, detail) values (new.project_id, new.id, actor, 'assign', left(new.assignee, 160)); end if;
  if new.status is distinct from old.status then insert into najm_inbox_audit(project_id, conv_id, actor, action, detail) values (new.project_id, new.id, actor, 'status', new.status); end if;
  return new;
end $$;
revoke all on function public.najm_inbox_conv_change() from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'najm_inbox_conv_change_t') then
    create trigger najm_inbox_conv_change_t before update on public.najm_inbox_convs for each row execute function public.najm_inbox_conv_change();
  end if;
end $$;

-- The service report for the last p_days days (1 to 90), for the people who answer in the project.
create or replace function public.najm_inbox_report(p_project uuid, p_days integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(coalesce(p_days, 7), 1), 90); since timestamptz := now() - make_interval(days => d); res jsonb;
begin
  if auth.uid() is null or not najm_inbox_can(p_project) then raise exception 'FORBIDDEN'; end if;
  with m as (select * from najm_inbox_msgs where project_id = p_project and created_at >= since),
  act as (select conv_id, bool_or(sender = 'agent') as team, bool_or(sender = 'ai') as ai from m where dir <> 'note' group by conv_id)
  select jsonb_build_object(
    'days', d,
    'convs_new', (select count(*) from najm_inbox_convs where project_id = p_project and created_at >= since),
    'convs_active', (select count(*) from act),
    'closed', (select count(*) from najm_inbox_convs where project_id = p_project and closed_at >= since and status = 'closed'),
    'open_now', (select count(*) from najm_inbox_convs where project_id = p_project and status <> 'closed'),
    'waiting_now', (select count(*) from najm_inbox_convs where project_id = p_project and status <> 'closed' and mode = 'human' and waiting_since is not null),
    'msgs_in', (select count(*) from m where dir = 'in'),
    'msgs_ai', (select count(*) from m where dir = 'out' and sender = 'ai'),
    'msgs_team', (select count(*) from m where dir = 'out' and sender = 'agent'),
    'failed', (select count(*) from m where dir = 'out' and status = 'failed'),
    'ai_only', (select count(*) from act where ai and not team),
    'handoffs', (select count(*) from najm_inbox_audit where project_id = p_project and created_at >= since and action = 'mode' and detail = 'human'),
    'reply_ai', (select jsonb_build_object('n', count(*), 'avg', coalesce(round(avg(reply_secs)), 0), 'median', coalesce(round(percentile_cont(0.5) within group (order by reply_secs)), 0)) from m where sender = 'ai' and reply_secs is not null),
    'reply_team', (select jsonb_build_object('n', count(*), 'avg', coalesce(round(avg(reply_secs)), 0), 'median', coalesce(round(percentile_cont(0.5) within group (order by reply_secs)), 0)) from m where sender = 'agent' and reply_secs is not null),
    'by_channel', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'name', x.name, 'convs', x.c) order by x.c desc) from (
        select ch.kind, ch.name, count(*) c from act join najm_inbox_convs cv on cv.id = act.conv_id join najm_inbox_channels ch on ch.id = cv.channel_id group by ch.id, ch.kind, ch.name) x), '[]'::jsonb),
    'by_agent', coalesce((select jsonb_agg(jsonb_build_object('who', x.author, 'replies', x.c, 'convs', x.cv, 'avg', x.a) order by x.c desc) from (
        select author, count(*) c, count(distinct conv_id) cv, coalesce(round(avg(reply_secs)), 0) a from m where sender = 'agent' and dir = 'out' and author <> '' group by author) x), '[]'::jsonb),
    'by_hour', (select jsonb_agg(coalesce(h.c, 0) order by g.h) from generate_series(0, 23) g(h) left join (
        select extract(hour from created_at at time zone 'Africa/Cairo')::int h, count(*) c from m where dir = 'in' group by 1) h on h.h = g.h),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', x.dy, 'in', x.i, 'out', x.o) order by x.dy) from (
        select to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD') as dy, count(*) filter (where dir = 'in') as i, count(*) filter (where dir = 'out') as o from m where dir <> 'note' group by 1) x), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.najm_inbox_report(uuid, integer) from public, anon;
grant execute on function public.najm_inbox_report(uuid, integer) to authenticated;

-- Conversations that waited for the team longer than the owner allows. Each is returned once, to be mailed.
create or replace function public.najm_inbox_late(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  with due as (
    select cv.id from najm_inbox_convs cv join najm_inbox_settings s on s.project_id = cv.project_id
    where s.alert_mins > 0 and cv.status <> 'closed' and cv.mode = 'human' and cv.alerted_at is null
      and cv.waiting_since is not null and cv.waiting_since <= now() - make_interval(mins => s.alert_mins)
    order by cv.waiting_since limit 50 for update of cv skip locked
  ), upd as (update najm_inbox_convs cv set alerted_at = now() from due where cv.id = due.id returning cv.*)
  select coalesce(jsonb_agg(jsonb_build_object('conv', u.id, 'project', u.project_id, 'project_name', p.name,
      'to', case when u.assignee <> '' then u.assignee else (select lower(au.email) from auth.users au where au.id = p.owner) end,
      'contact', coalesce(nullif(c.name, ''), ''), 'mins', floor(extract(epoch from now() - u.waiting_since) / 60)::int, 'text', left(u.last_text, 200))), '[]'::jsonb)
    into res from upd u join najm_projects p on p.id = u.project_id join najm_inbox_contacts c on c.id = u.contact_id;
  return res;
end $$;
revoke all on function public.najm_inbox_late(text) from public, authenticated;
grant execute on function public.najm_inbox_late(text) to anon;

create or replace function public.najm_inbox_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_inbox_convs cv join najm_inbox_settings s on s.project_id = cv.project_id
      where s.alert_mins > 0 and cv.status <> 'closed' and cv.mode = 'human' and cv.alerted_at is null
        and cv.waiting_since is not null and cv.waiting_since <= now() - make_interval(mins => s.alert_mins)) then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/inbox', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_inbox_tick() from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'najm-inbox-late') then
    perform cron.schedule('najm-inbox-late', '*/5 * * * *', 'select public.najm_inbox_tick()');
  end if;
end $$;
