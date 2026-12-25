-- v92 (24 Dec 2026): customer conversations. One inbox per project that gathers what customers write on every
-- connected channel (the site's own chat first, then Telegram, WhatsApp, Messenger, Instagram), answered by the
-- assistant or by the team. Additive only: new tables and new functions, nothing existing is changed.

create or replace function public.najm_inbox_can(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select najm_owns(p_project) or coalesce(najm_member_role(p_project) in ('editor', 'orders'), false)
$$;
revoke all on function public.najm_inbox_can(uuid) from public, anon;
grant execute on function public.najm_inbox_can(uuid) to authenticated;

create table if not exists public.najm_inbox_settings (
  project_id uuid primary key references public.najm_projects(id) on delete cascade,
  ai_on boolean not null default true,
  tone text not null default '' check (char_length(tone) <= 300),
  knowledge text not null default '' check (char_length(knowledge) <= 12000),
  away text not null default '' check (char_length(away) <= 500),
  hours jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- A connected channel. The credentials (secret) are never readable from the browser: the table has no policy.
create table if not exists public.najm_inbox_channels (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  kind text not null check (kind in ('site', 'widget', 'telegram', 'whatsapp', 'messenger', 'instagram', 'email')),
  external_id text not null default '' check (char_length(external_id) <= 120),
  name text not null default '' check (char_length(name) <= 120),
  secret jsonb not null default '{}'::jsonb,
  hook_key text not null default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists najm_inbox_channels_site on public.najm_inbox_channels(project_id, kind) where kind in ('site', 'widget');
create unique index if not exists najm_inbox_channels_ext on public.najm_inbox_channels(kind, external_id) where external_id <> '';
create index if not exists najm_inbox_channels_project on public.najm_inbox_channels(project_id);

create table if not exists public.najm_inbox_contacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  channel_id uuid not null references public.najm_inbox_channels(id) on delete cascade,
  external_id text not null check (char_length(external_id) between 1 and 120),
  name text not null default '' check (char_length(name) <= 120),
  phone text not null default '' check (char_length(phone) <= 30),
  email text not null default '' check (char_length(email) <= 160),
  tags text[] not null default '{}',
  notes text not null default '' check (char_length(notes) <= 2000),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (channel_id, external_id)
);
create index if not exists najm_inbox_contacts_project on public.najm_inbox_contacts(project_id);

-- One conversation per contact on a channel; a new message reopens a closed one.
create table if not exists public.najm_inbox_convs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  channel_id uuid not null references public.najm_inbox_channels(id) on delete cascade,
  contact_id uuid not null unique references public.najm_inbox_contacts(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'pending', 'closed')),
  mode text not null default 'ai' check (mode in ('ai', 'human')),
  assignee text not null default '' check (char_length(assignee) <= 160),
  tags text[] not null default '{}',
  unread integer not null default 0,
  last_at timestamptz not null default now(),
  last_text text not null default '',
  last_by text not null default 'customer',
  waiting_since timestamptz,
  summary text not null default '' check (char_length(summary) <= 1000),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists najm_inbox_convs_project on public.najm_inbox_convs(project_id, last_at desc);

create table if not exists public.najm_inbox_msgs (
  id bigint generated always as identity primary key,
  conv_id uuid not null references public.najm_inbox_convs(id) on delete cascade,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  dir text not null check (dir in ('in', 'out', 'note')),
  sender text not null check (sender in ('customer', 'ai', 'agent', 'system')),
  author text not null default '',
  body text not null check (char_length(body) between 1 and 4000),
  media jsonb,
  ext_id text,
  status text not null default 'sent' check (status in ('sent', 'delivered', 'read', 'failed')),
  reply_secs integer,
  created_at timestamptz not null default now()
);
create index if not exists najm_inbox_msgs_conv on public.najm_inbox_msgs(conv_id, id);
create index if not exists najm_inbox_msgs_project on public.najm_inbox_msgs(project_id, created_at);
create unique index if not exists najm_inbox_msgs_ext on public.najm_inbox_msgs(conv_id, ext_id) where ext_id is not null;

create table if not exists public.najm_inbox_canned (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists najm_inbox_canned_project on public.najm_inbox_canned(project_id);

alter table public.najm_inbox_settings enable row level security;
alter table public.najm_inbox_channels enable row level security;
alter table public.najm_inbox_contacts enable row level security;
alter table public.najm_inbox_convs enable row level security;
alter table public.najm_inbox_msgs enable row level security;
alter table public.najm_inbox_canned enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_settings' and policyname = 'najm_inbox_settings_rw') then
    create policy najm_inbox_settings_rw on public.najm_inbox_settings for all to authenticated using (najm_inbox_can(project_id)) with check (najm_inbox_can(project_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_contacts' and policyname = 'najm_inbox_contacts_sel') then
    create policy najm_inbox_contacts_sel on public.najm_inbox_contacts for select to authenticated using (najm_inbox_can(project_id));
    create policy najm_inbox_contacts_upd on public.najm_inbox_contacts for update to authenticated using (najm_inbox_can(project_id)) with check (najm_inbox_can(project_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_convs' and policyname = 'najm_inbox_convs_sel') then
    create policy najm_inbox_convs_sel on public.najm_inbox_convs for select to authenticated using (najm_inbox_can(project_id));
    create policy najm_inbox_convs_upd on public.najm_inbox_convs for update to authenticated using (najm_inbox_can(project_id)) with check (najm_inbox_can(project_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_msgs' and policyname = 'najm_inbox_msgs_sel') then
    create policy najm_inbox_msgs_sel on public.najm_inbox_msgs for select to authenticated using (najm_inbox_can(project_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'najm_inbox_canned' and policyname = 'najm_inbox_canned_rw') then
    create policy najm_inbox_canned_rw on public.najm_inbox_canned for all to authenticated using (najm_inbox_can(project_id)) with check (najm_inbox_can(project_id));
  end if;
end $$;

-- The site's own chat is the first channel: created the first time a visitor writes on a published site.
create or replace function public.najm_inbox_site(p_secret text, p_slug text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; cid uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select id into pid from najm_projects where slug = lower(p_slug) and published and archived_at is null limit 1;
  if pid is null then return null; end if;
  select id into cid from najm_inbox_channels where project_id = pid and kind = 'site';
  if cid is null then
    insert into najm_inbox_channels(project_id, kind, name) values (pid, 'site', 'site') on conflict do nothing;
    select id into cid from najm_inbox_channels where project_id = pid and kind = 'site';
  end if;
  return cid;
end $$;
revoke all on function public.najm_inbox_site(text, text) from public;
grant execute on function public.najm_inbox_site(text, text) to anon, authenticated;

-- A customer's message arrives (server only). Returns the conversation, who should answer, and whether it is a repeat.
create or replace function public.najm_inbox_in(p_secret text, p_channel uuid, p_ext text, p_name text, p_body text, p_ext_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ch najm_inbox_channels; ct uuid; cv najm_inbox_convs; mid bigint; txt text; ai boolean; recent int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into ch from najm_inbox_channels where id = p_channel and active;
  if not found then return null; end if;
  txt := left(btrim(coalesce(p_body, '')), 4000);
  if txt = '' or coalesce(p_ext, '') = '' or char_length(p_ext) > 120 then return null; end if;
  insert into najm_inbox_contacts(project_id, channel_id, external_id, name) values (ch.project_id, ch.id, p_ext, left(coalesce(p_name, ''), 120))
    on conflict (channel_id, external_id) do update set last_seen = now(),
      name = case when najm_inbox_contacts.name = '' then excluded.name else najm_inbox_contacts.name end
    returning id into ct;
  select * into cv from najm_inbox_convs where contact_id = ct for update;
  if not found then
    insert into najm_inbox_convs(project_id, channel_id, contact_id) values (ch.project_id, ch.id, ct) on conflict (contact_id) do nothing;
    select * into cv from najm_inbox_convs where contact_id = ct for update;
  end if;
  if p_ext_id is not null and exists (select 1 from najm_inbox_msgs where conv_id = cv.id and ext_id = p_ext_id) then
    return jsonb_build_object('conv', cv.id, 'project', ch.project_id, 'dup', true);
  end if;
  select count(*) into recent from najm_inbox_msgs where conv_id = cv.id and dir = 'in' and created_at > now() - interval '1 hour';
  if recent >= 80 then return jsonb_build_object('conv', cv.id, 'project', ch.project_id, 'limited', true); end if;
  insert into najm_inbox_msgs(conv_id, project_id, dir, sender, body, ext_id) values (cv.id, ch.project_id, 'in', 'customer', txt, p_ext_id) returning id into mid;
  update najm_inbox_convs set last_at = now(), last_text = left(txt, 200), last_by = 'customer', unread = unread + 1,
    mode = case when status = 'closed' then 'ai' else mode end,
    status = case when status = 'closed' then 'open' else status end,
    closed_at = null, waiting_since = coalesce(waiting_since, now())
    where id = cv.id returning * into cv;
  select coalesce((select ai_on from najm_inbox_settings where project_id = ch.project_id), true) into ai;
  return jsonb_build_object('conv', cv.id, 'project', ch.project_id, 'msg', mid, 'mode', cv.mode, 'ai_on', ai, 'kind', ch.kind, 'dup', false);
end $$;
revoke all on function public.najm_inbox_in(text, uuid, text, text, text, text) from public;
grant execute on function public.najm_inbox_in(text, uuid, text, text, text, text) to anon, authenticated;

-- The assistant's (or the system's) answer is recorded (server only). A handoff gives the conversation to the team.
create or replace function public.najm_inbox_out(p_secret text, p_conv uuid, p_by text, p_body text, p_ext_id text, p_handoff boolean, p_summary text) returns bigint
language plpgsql security definer set search_path = public as $$
declare cv najm_inbox_convs; mid bigint; txt text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_by not in ('ai', 'system') then raise exception 'bad author'; end if;
  select * into cv from najm_inbox_convs where id = p_conv for update;
  if not found then return null; end if;
  txt := left(btrim(coalesce(p_body, '')), 4000);
  if txt <> '' then
    insert into najm_inbox_msgs(conv_id, project_id, dir, sender, body, ext_id, reply_secs)
      values (cv.id, cv.project_id, 'out', p_by, txt, p_ext_id, case when cv.waiting_since is null then null else greatest(0, extract(epoch from now() - cv.waiting_since))::int end)
      returning id into mid;
  end if;
  update najm_inbox_convs set last_at = now(),
    last_text = case when txt <> '' then left(txt, 200) else last_text end,
    last_by = case when txt <> '' then p_by else last_by end,
    waiting_since = case when coalesce(p_handoff, false) then coalesce(waiting_since, now()) when txt <> '' then null else waiting_since end,
    mode = case when coalesce(p_handoff, false) then 'human' else mode end,
    status = case when coalesce(p_handoff, false) then 'pending' else status end,
    summary = case when coalesce(p_handoff, false) and coalesce(p_summary, '') <> '' then left(p_summary, 1000) else summary end
    where id = cv.id;
  return mid;
end $$;
revoke all on function public.najm_inbox_out(text, uuid, text, text, text, boolean, text) from public;
grant execute on function public.najm_inbox_out(text, uuid, text, text, text, boolean, text) to anon, authenticated;

-- A team member answers or leaves an internal note. Answering takes the conversation over from the assistant.
create or replace function public.najm_inbox_reply(p_conv uuid, p_body text, p_note boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cv najm_inbox_convs; mid bigint; txt text; me text; ch najm_inbox_channels; ext text;
begin
  select * into cv from najm_inbox_convs where id = p_conv for update;
  if not found or not najm_inbox_can(cv.project_id) then raise exception 'FORBIDDEN'; end if;
  txt := left(btrim(coalesce(p_body, '')), 4000);
  if txt = '' then raise exception 'EMPTY'; end if;
  me := lower(coalesce(auth.jwt() ->> 'email', ''));
  if coalesce(p_note, false) then
    insert into najm_inbox_msgs(conv_id, project_id, dir, sender, author, body) values (cv.id, cv.project_id, 'note', 'agent', me, txt) returning id into mid;
    return jsonb_build_object('msg', mid, 'note', true);
  end if;
  insert into najm_inbox_msgs(conv_id, project_id, dir, sender, author, body, reply_secs)
    values (cv.id, cv.project_id, 'out', 'agent', me, txt, case when cv.waiting_since is null then null else greatest(0, extract(epoch from now() - cv.waiting_since))::int end)
    returning id into mid;
  update najm_inbox_convs set last_at = now(), last_text = left(txt, 200), last_by = 'agent', unread = 0, waiting_since = null,
    mode = 'human', status = 'open', closed_at = null, assignee = case when assignee = '' then me else assignee end where id = cv.id;
  select * into ch from najm_inbox_channels where id = cv.channel_id;
  select external_id into ext from najm_inbox_contacts where id = cv.contact_id;
  return jsonb_build_object('msg', mid, 'note', false, 'channel', ch.id, 'kind', ch.kind, 'ext', ext, 'active', ch.active);
end $$;
revoke all on function public.najm_inbox_reply(uuid, text, boolean) from public, anon;
grant execute on function public.najm_inbox_reply(uuid, text, boolean) to authenticated;

-- Delivery result of an outgoing message (server only).
create or replace function public.najm_inbox_mark(p_secret text, p_msg bigint, p_status text, p_ext_id text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_status not in ('sent', 'delivered', 'read', 'failed') then return false; end if;
  update najm_inbox_msgs set status = p_status, ext_id = coalesce(ext_id, p_ext_id) where id = p_msg and dir = 'out';
  return found;
end $$;
revoke all on function public.najm_inbox_mark(text, bigint, text, text) from public;
grant execute on function public.najm_inbox_mark(text, bigint, text, text) to anon, authenticated;

-- What a site visitor sees of their own conversation (server only; the visitor id is the visitor's own random key).
-- p_after < 0 returns the last messages so the chat survives a page reload; otherwise only the team's new answers.
create or replace function public.najm_inbox_visitor(p_secret text, p_channel uuid, p_ext text, p_after bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cv najm_inbox_convs; rows jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select c.* into cv from najm_inbox_convs c join najm_inbox_contacts t on t.id = c.contact_id where t.channel_id = p_channel and t.external_id = p_ext;
  if not found then return jsonb_build_object('mode', 'ai', 'msgs', '[]'::jsonb); end if;
  if p_after < 0 then
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'by', sender) order by id), '[]'::jsonb) into rows
      from (select id, body, sender from najm_inbox_msgs where conv_id = cv.id and dir <> 'note' order by id desc limit 30) x;
  else
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'body', body, 'by', sender) order by id), '[]'::jsonb) into rows
      from (select id, body, sender from najm_inbox_msgs where conv_id = cv.id and dir = 'out' and sender in ('agent', 'system') and id > p_after order by id limit 20) x;
  end if;
  return jsonb_build_object('mode', cv.mode, 'msgs', rows);
end $$;
revoke all on function public.najm_inbox_visitor(text, uuid, text, bigint) from public;
grant execute on function public.najm_inbox_visitor(text, uuid, text, bigint) to anon, authenticated;

-- The last messages of a conversation, for the assistant's answer (server only).
create or replace function public.najm_inbox_history(p_secret text, p_conv uuid, p_limit integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('by', sender, 'body', body) order by id), '[]'::jsonb)
    from (select id, sender, body from najm_inbox_msgs where conv_id = p_conv and dir <> 'note' order by id desc limit least(greatest(coalesce(p_limit, 12), 1), 30)) x);
end $$;
revoke all on function public.najm_inbox_history(text, uuid, integer) from public;
grant execute on function public.najm_inbox_history(text, uuid, integer) to anon, authenticated;

-- What the assistant knows about the business (server only): the project's memory and page, and the inbox settings.
create or replace function public.najm_inbox_brain(p_secret text, p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return (select jsonb_build_object('name', p.name, 'kind', p.kind, 'slug', p.slug, 'published', p.published, 'memory', p.memory, 'html', left(coalesce(p.html, ''), 120000),
      'ai_on', coalesce(s.ai_on, true), 'tone', coalesce(s.tone, ''), 'knowledge', coalesce(s.knowledge, ''), 'away', coalesce(s.away, ''), 'hours', coalesce(s.hours, '{}'::jsonb))
    from najm_projects p left join najm_inbox_settings s on s.project_id = p.id where p.id = p_project and p.archived_at is null);
end $$;
revoke all on function public.najm_inbox_brain(text, uuid) from public;
grant execute on function public.najm_inbox_brain(text, uuid) to anon, authenticated;

-- The assistant's answer on a channel costs the owner the same stars as a site chat answer, under the same daily ceiling.
create or replace function public.najm_inbox_charge(p_secret text, p_project uuid, p_cost integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare o uuid; ok boolean; spent int;
begin
  if not najm_secret_ok(p_secret) then return false; end if;
  if p_cost <= 0 or p_cost > 50 then return false; end if;
  select owner into o from najm_projects where id = p_project and archived_at is null;
  if o is null then return false; end if;
  select coalesce(-sum(delta), 0) into spent from najm_credit_log where user_id = o and reason = 'inbox chat ' || p_project::text and created_at > now() - interval '1 day';
  if spent + p_cost > najm_setting_num('site_chat_daily_stars', 3000) then return false; end if;
  update najm_profiles set credits = credits - p_cost where id = o and credits >= p_cost returning true into ok;
  if ok then insert into najm_credit_log(user_id, delta, reason) values (o, -p_cost, 'inbox chat ' || p_project::text); end if;
  return coalesce(ok, false);
end $$;
revoke all on function public.najm_inbox_charge(text, uuid, integer) from public;
grant execute on function public.najm_inbox_charge(text, uuid, integer) to anon, authenticated;

-- Channels as the team sees them: never the credentials.
create or replace function public.najm_inbox_channels_list(p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when najm_inbox_can(p_project) then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'name', name, 'external_id', external_id, 'active', active, 'created_at', created_at) order by created_at)
    from najm_inbox_channels where project_id = p_project), '[]'::jsonb) end
$$;
revoke all on function public.najm_inbox_channels_list(uuid) from public, anon;
grant execute on function public.najm_inbox_channels_list(uuid) to authenticated;

-- Connecting a channel happens on the server after its credentials were checked with the service (server only).
create or replace function public.najm_inbox_channel_save(p_secret text, p_project uuid, p_kind text, p_external text, p_name text, p_value jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ch najm_inbox_channels; mine boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into ch from najm_inbox_channels where kind = p_kind and external_id = p_external and p_external <> '';
  mine := found;
  if mine and ch.project_id <> p_project then
    if ch.active then return jsonb_build_object('error', 'TAKEN'); end if;
    update najm_inbox_channels set external_id = '' where id = ch.id; -- released by the project that disconnected it
    mine := false;
  end if;
  if mine then
    update najm_inbox_channels set secret = coalesce(p_value, '{}'::jsonb), name = left(coalesce(p_name, ''), 120), active = true where id = ch.id returning * into ch;
  else
    insert into najm_inbox_channels(project_id, kind, external_id, name, secret) values (p_project, p_kind, coalesce(p_external, ''), left(coalesce(p_name, ''), 120), coalesce(p_value, '{}'::jsonb)) returning * into ch;
  end if;
  return jsonb_build_object('id', ch.id, 'hook_key', ch.hook_key);
end $$;
revoke all on function public.najm_inbox_channel_save(text, uuid, text, text, text, jsonb) from public;
grant execute on function public.najm_inbox_channel_save(text, uuid, text, text, text, jsonb) to anon, authenticated;

create or replace function public.najm_inbox_channel_secret(p_secret text, p_channel uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return (select jsonb_build_object('id', id, 'project', project_id, 'kind', kind, 'external_id', external_id, 'secret', secret, 'hook_key', hook_key, 'active', active) from najm_inbox_channels where id = p_channel);
end $$;
revoke all on function public.najm_inbox_channel_secret(text, uuid) from public;
grant execute on function public.najm_inbox_channel_secret(text, uuid) to anon, authenticated;

-- Disconnecting keeps the conversations and forgets the credentials (owner and editors).
create or replace function public.najm_inbox_channel_off(p_channel uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from najm_inbox_channels where id = p_channel;
  if pid is null or not najm_agent_can(pid) then raise exception 'FORBIDDEN'; end if;
  update najm_inbox_channels set active = false, secret = '{}'::jsonb where id = p_channel and kind not in ('site', 'widget');
  return found;
end $$;
revoke all on function public.najm_inbox_channel_off(uuid) from public, anon;
grant execute on function public.najm_inbox_channel_off(uuid) to authenticated;

-- A handed-over project must not keep the previous owner's channel credentials.
create or replace function public.najm_inbox_on_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner is distinct from old.owner then
    update najm_inbox_channels set active = false, secret = '{}'::jsonb where project_id = new.id and kind not in ('site', 'widget');
  end if;
  return new;
end $$;
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'najm_inbox_on_owner') then
    create trigger najm_inbox_on_owner after update of owner on public.najm_projects for each row execute function public.najm_inbox_on_owner();
  end if;
end $$;
