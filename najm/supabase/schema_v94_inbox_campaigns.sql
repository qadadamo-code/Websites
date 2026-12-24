-- v94: conversations service, campaigns. Additive only. A campaign sends one message to the customers who already
-- wrote to the business on one channel. The platforms' own rules are kept: WhatsApp needs an approved template,
-- Messenger and Instagram reach only customers who wrote in the last 24 hours, and a customer can opt out.

alter table public.najm_inbox_contacts add column if not exists no_campaigns boolean not null default false;

create table if not exists public.najm_inbox_campaigns (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  channel_id uuid not null references public.najm_inbox_channels(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  body text not null check (char_length(body) between 1 and 2000),
  template jsonb,
  tag text not null default '' check (char_length(tag) <= 40),
  status text not null default 'scheduled' check (status in ('scheduled', 'sending', 'done', 'canceled')),
  scheduled_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists najm_inbox_campaigns_project on public.najm_inbox_campaigns(project_id, created_at desc);
create index if not exists najm_inbox_campaigns_due on public.najm_inbox_campaigns(scheduled_at) where status in ('scheduled', 'sending');

create table if not exists public.najm_inbox_sends (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.najm_inbox_campaigns(id) on delete cascade,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  conv_id uuid not null references public.najm_inbox_convs(id) on delete cascade,
  ext text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  error text not null default '',
  taken_at timestamptz,
  sent_at timestamptz,
  unique (campaign_id, conv_id)
);
create index if not exists najm_inbox_sends_pending on public.najm_inbox_sends(campaign_id) where status = 'pending';

alter table public.najm_inbox_campaigns enable row level security;
alter table public.najm_inbox_sends enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_campaigns' and policyname = 'najm_inbox_campaigns_read') then
    create policy najm_inbox_campaigns_read on public.najm_inbox_campaigns for select to authenticated using (najm_inbox_can(project_id));
  end if;
end $$;
revoke all on public.najm_inbox_campaigns from anon;
revoke all on public.najm_inbox_sends from anon, authenticated;

-- Who a campaign on this channel would reach.
create or replace function public.najm_inbox_audience(p_channel uuid, p_tag text) returns table (conv_id uuid, ext text)
language sql stable security definer set search_path = public as $$
  select cv.id, c.external_id from najm_inbox_contacts c
    join najm_inbox_channels ch on ch.id = c.channel_id
    join najm_inbox_convs cv on cv.contact_id = c.id
  where c.channel_id = p_channel and ch.active and not c.no_campaigns
    and (coalesce(p_tag, '') = '' or p_tag = any(c.tags) or p_tag = any(cv.tags))
    and (ch.kind not in ('messenger', 'instagram') or exists (
      select 1 from najm_inbox_msgs m where m.conv_id = cv.id and m.dir = 'in' and m.created_at >= now() - interval '23 hours'))
  order by c.last_seen desc limit 2000
$$;
revoke all on function public.najm_inbox_audience(uuid, text) from public, anon, authenticated;

create or replace function public.najm_inbox_campaign_count(p_channel uuid, p_tag text) returns integer
language plpgsql stable security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from najm_inbox_channels where id = p_channel;
  if pid is null or auth.uid() is null or not najm_agent_can(pid) then raise exception 'FORBIDDEN'; end if;
  return (select count(*) from najm_inbox_audience(p_channel, left(coalesce(p_tag, ''), 40)));
end $$;
revoke all on function public.najm_inbox_campaign_count(uuid, text) from public, anon;
grant execute on function public.najm_inbox_campaign_count(uuid, text) to authenticated;

-- Create a campaign and fix its audience now. Owner and editors only; five campaigns a day per project.
create or replace function public.najm_inbox_campaign_create(p_channel uuid, p_name text, p_body text, p_template jsonb, p_tag text, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ch record; cid uuid; n int; nm text := btrim(coalesce(p_name, '')); txt text := btrim(coalesce(p_body, '')); tpl jsonb := null; at timestamptz := greatest(coalesce(p_at, now()), now());
begin
  select * into ch from najm_inbox_channels where id = p_channel;
  if ch.id is null or auth.uid() is null or not najm_agent_can(ch.project_id) then raise exception 'FORBIDDEN'; end if;
  if not ch.active or ch.kind not in ('telegram', 'whatsapp', 'messenger', 'instagram') then return jsonb_build_object('error', 'CHANNEL'); end if;
  if char_length(nm) not between 1 and 80 or char_length(txt) not between 1 and 2000 then return jsonb_build_object('error', 'INPUT'); end if;
  if at > now() + interval '60 days' then return jsonb_build_object('error', 'INPUT'); end if;
  if ch.kind = 'whatsapp' then
    if coalesce(p_template->>'name', '') !~ '^[a-z0-9_]{1,200}$' or coalesce(p_template->>'lang', '') !~ '^[a-z]{2}(_[A-Z]{2})?$' then return jsonb_build_object('error', 'TEMPLATE'); end if;
    tpl := jsonb_build_object('name', p_template->>'name', 'lang', p_template->>'lang');
  end if;
  if (select count(*) from najm_inbox_campaigns where project_id = ch.project_id and created_at >= now() - interval '1 day' and status <> 'canceled') >= 5 then return jsonb_build_object('error', 'DAILY_LIMIT'); end if;
  insert into najm_inbox_campaigns(project_id, channel_id, name, body, template, tag, scheduled_at, created_by)
    values (ch.project_id, ch.id, nm, txt, tpl, left(coalesce(p_tag, ''), 40), at, lower(coalesce(auth.jwt() ->> 'email', ''))) returning id into cid;
  insert into najm_inbox_sends(campaign_id, project_id, conv_id, ext) select cid, ch.project_id, a.conv_id, a.ext from najm_inbox_audience(ch.id, left(coalesce(p_tag, ''), 40)) a;
  get diagnostics n = row_count;
  if n = 0 then
    update najm_inbox_campaigns set status = 'canceled', finished_at = now() where id = cid;
    return jsonb_build_object('error', 'EMPTY');
  end if;
  return jsonb_build_object('id', cid, 'total', n);
end $$;
revoke all on function public.najm_inbox_campaign_create(uuid, text, text, jsonb, text, timestamptz) from public, anon;
grant execute on function public.najm_inbox_campaign_create(uuid, text, text, jsonb, text, timestamptz) to authenticated;

create or replace function public.najm_inbox_campaign_cancel(p_campaign uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from najm_inbox_campaigns where id = p_campaign;
  if pid is null or auth.uid() is null or not najm_agent_can(pid) then raise exception 'FORBIDDEN'; end if;
  update najm_inbox_campaigns set status = 'canceled', finished_at = now() where id = p_campaign and status in ('scheduled', 'sending');
  if not found then return false; end if;
  update najm_inbox_sends set status = 'skipped' where campaign_id = p_campaign and status = 'pending';
  return true;
end $$;
revoke all on function public.najm_inbox_campaign_cancel(uuid) from public, anon;
grant execute on function public.najm_inbox_campaign_cancel(uuid) to authenticated;

-- Campaigns with their real numbers. "replied" = customers who wrote within three days after receiving it.
create or replace function public.najm_inbox_campaigns_list(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_inbox_can(p_project) then raise exception 'FORBIDDEN'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select c.id, c.name, c.body, c.tag, c.status, c.scheduled_at, c.finished_at, c.created_at, c.channel_id, ch.kind, ch.name as channel, c.template->>'name' as template,
      (select count(*) from najm_inbox_sends s where s.campaign_id = c.id) as total,
      (select count(*) from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'sent') as sent,
      (select count(*) from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'failed') as failed,
      (select count(*) from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'pending') as pending,
      (select count(*) from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'sent' and exists (
        select 1 from najm_inbox_msgs m where m.conv_id = s.conv_id and m.dir = 'in' and m.created_at > s.sent_at and m.created_at <= s.sent_at + interval '3 days')) as replied
    from najm_inbox_campaigns c join najm_inbox_channels ch on ch.id = c.channel_id where c.project_id = p_project order by c.created_at desc limit 50) x), '[]'::jsonb);
end $$;
revoke all on function public.najm_inbox_campaigns_list(uuid) from public, anon;
grant execute on function public.najm_inbox_campaigns_list(uuid) to authenticated;

-- The server takes the next messages to send from campaigns that are due.
create or replace function public.najm_inbox_campaign_take(p_secret text, p_limit integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_inbox_campaigns set status = 'sending', started_at = coalesce(started_at, now()) where status = 'scheduled' and scheduled_at <= now();
  with due as (
    select s.id from najm_inbox_sends s join najm_inbox_campaigns c on c.id = s.campaign_id
    where c.status = 'sending' and s.status = 'pending' and (s.taken_at is null or s.taken_at < now() - interval '10 minutes')
    order by s.id limit least(greatest(coalesce(p_limit, 50), 1), 200) for update of s skip locked
  ), upd as (update najm_inbox_sends s set taken_at = now() from due where s.id = due.id returning s.*)
  select coalesce(jsonb_agg(jsonb_build_object('send', u.id, 'campaign', u.campaign_id, 'channel', c.channel_id, 'conv', u.conv_id, 'ext', u.ext, 'body', c.body, 'template', c.template)), '[]'::jsonb)
    into res from upd u join najm_inbox_campaigns c on c.id = u.campaign_id;
  -- a campaign whose audience is finished is closed
  update najm_inbox_campaigns c set status = 'done', finished_at = now() where c.status = 'sending' and not exists (select 1 from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'pending');
  return res;
end $$;
revoke all on function public.najm_inbox_campaign_take(text, integer) from public, authenticated;
grant execute on function public.najm_inbox_campaign_take(text, integer) to anon;

-- The result of one send. A delivered message is written into the customer's conversation, so the team sees it there.
create or replace function public.najm_inbox_campaign_mark(p_secret text, p_send bigint, p_ok boolean, p_error text, p_ext_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare s record; c record;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into s from najm_inbox_sends where id = p_send and status = 'pending' for update;
  if s.id is null then return false; end if;
  select * into c from najm_inbox_campaigns where id = s.campaign_id;
  if coalesce(p_ok, false) then
    update najm_inbox_sends set status = 'sent', sent_at = now(), error = '' where id = s.id;
    insert into najm_inbox_msgs(conv_id, project_id, dir, sender, author, body, ext_id) values (s.conv_id, s.project_id, 'out', 'system', 'campaign', c.body, nullif(left(coalesce(p_ext_id, ''), 300), ''))
      on conflict do nothing;
    update najm_inbox_convs set last_at = now(), last_text = left(c.body, 200), last_by = 'system' where id = s.conv_id;
  else
    update najm_inbox_sends set status = 'failed', error = left(coalesce(p_error, ''), 60) where id = s.id;
  end if;
  update najm_inbox_campaigns x set status = 'done', finished_at = now() where x.id = s.campaign_id and x.status = 'sending' and not exists (select 1 from najm_inbox_sends z where z.campaign_id = x.id and z.status = 'pending');
  return true;
end $$;
revoke all on function public.najm_inbox_campaign_mark(text, bigint, boolean, text, text) from public, authenticated;
grant execute on function public.najm_inbox_campaign_mark(text, bigint, boolean, text, text) to anon;

-- A customer asked to stop receiving campaigns.
create or replace function public.najm_inbox_optout(p_secret text, p_conv uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_inbox_contacts c set no_campaigns = true from najm_inbox_convs cv where cv.id = p_conv and c.id = cv.contact_id;
  return found;
end $$;
revoke all on function public.najm_inbox_optout(text, uuid) from public, authenticated;
grant execute on function public.najm_inbox_optout(text, uuid) to anon;

create or replace function public.najm_inbox_campaign_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_inbox_campaigns c where (c.status = 'scheduled' and c.scheduled_at <= now())
      or (c.status = 'sending' and exists (select 1 from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'pending' and (s.taken_at is null or s.taken_at < now() - interval '10 minutes')))) then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/inbox', body := '{"job":"campaigns"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_inbox_campaign_tick() from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'najm-inbox-campaigns') then
    perform cron.schedule('najm-inbox-campaigns', '*/5 * * * *', 'select public.najm_inbox_campaign_tick()');
  end if;
end $$;
