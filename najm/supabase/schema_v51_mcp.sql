-- Najm v51: Claude connector (remote MCP server with OAuth 2.1). Applied live as migration najm_v49_mcp on 11 Dec 2026.
-- Safe to run again.
--
-- Claude (or another AI assistant) connects to https://<app>/api/mcp. The owner approves the connection on a Najm page
-- while signed in; Claude then gets an access token (1 hour) and a refresh token (rotated on every use, 30 days,
-- connection ends 90 days after approval). Tokens never reach the database: only their sha256 does.
-- Every tool call runs through najm_mcp_op, which takes the user from the connection itself, so a tool can only see
-- and change the projects that user owns. Changes to a published site always land as a draft.

-- ───────────── Tables (no client access at all) ─────────────
create table if not exists najm_mcp_codes (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_hash text not null,
  client_name text not null,
  redirect_uri text not null,
  challenge text not null,
  scopes text[] not null,
  resource text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists najm_mcp_codes_user on najm_mcp_codes(user_id);

create table if not exists najm_mcp_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_hash text not null,
  client_name text not null,
  scopes text[] not null,
  resource text not null,
  at_hash text unique,
  at_exp timestamptz,
  rt_hash text unique,
  rt_exp timestamptz,
  prev_hash text,
  prev_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by text,
  last_used_at timestamptz,
  calls bigint not null default 0,
  win_start timestamptz,
  win_count int not null default 0,
  build_win_start timestamptz,
  build_count int not null default 0
);
create index if not exists najm_mcp_grants_user on najm_mcp_grants(user_id, created_at desc);
create index if not exists najm_mcp_grants_prev on najm_mcp_grants(prev_hash) where prev_hash is not null;

create table if not exists najm_mcp_log (
  id bigint generated always as identity primary key,
  grant_id uuid references najm_mcp_grants(id) on delete cascade,
  user_id uuid not null,
  tool text not null,
  project_id uuid,
  status text not null,
  created_at timestamptz not null default now()
);
create index if not exists najm_mcp_log_user on najm_mcp_log(user_id, created_at desc);

alter table najm_mcp_codes enable row level security;
alter table najm_mcp_grants enable row level security;
alter table najm_mcp_log enable row level security;
revoke all on najm_mcp_codes, najm_mcp_grants, najm_mcp_log from anon, authenticated;

-- ───────────── 1. Approval (the signed-in owner, on the Najm consent page) ─────────────
create or replace function najm_mcp_code_issue(p_code_hash text, p_client_hash text, p_client_name text, p_redirect text,
  p_challenge text, p_scopes text[], p_resource text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not najm_aal_ok() then raise exception 'MFA_REQUIRED'; end if;
  if coalesce((select suspended from najm_profiles where id = uid), false) then raise exception 'SUSPENDED'; end if;
  if p_code_hash !~ '^[0-9a-f]{64}$' or p_client_hash !~ '^[0-9a-f]{64}$' or p_challenge !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'bad input'; end if;
  if p_redirect not in ('https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback') then raise exception 'bad redirect'; end if;
  delete from najm_mcp_codes where expires_at < now();
  if (select count(*) from najm_mcp_codes where user_id = uid) >= 20 then raise exception 'TOO_MANY'; end if;
  insert into najm_mcp_codes(code_hash, user_id, client_hash, client_name, redirect_uri, challenge, scopes, resource, expires_at)
    values (p_code_hash, uid, p_client_hash, left(coalesce(nullif(trim(p_client_name), ''), 'Claude'), 80), p_redirect, p_challenge,
            coalesce(p_scopes, array['najm.read']), left(p_resource, 300), now() + interval '2 minutes');
  return true;
end $$;
revoke execute on function najm_mcp_code_issue(text, text, text, text, text, text[], text) from public, anon;
grant execute on function najm_mcp_code_issue(text, text, text, text, text, text[], text) to authenticated;

-- ───────────── 2. Code -> tokens (server only) ─────────────
create or replace function najm_mcp_exchange(p_secret text, p_code_hash text, p_client_hash text, p_redirect text,
  p_challenge text, p_resource text, p_at_hash text, p_rt_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c najm_mcp_codes; g uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  -- one use only: the code is gone before any check
  delete from najm_mcp_codes where code_hash = p_code_hash returning * into c;
  if c.code_hash is null then return jsonb_build_object('ok', false, 'error', 'unknown or already used code'); end if;
  if c.expires_at < now() then return jsonb_build_object('ok', false, 'error', 'code expired'); end if;
  if c.client_hash <> p_client_hash then return jsonb_build_object('ok', false, 'error', 'client mismatch'); end if;
  if c.redirect_uri <> p_redirect then return jsonb_build_object('ok', false, 'error', 'redirect_uri mismatch'); end if;
  if c.challenge <> p_challenge then return jsonb_build_object('ok', false, 'error', 'PKCE verification failed'); end if;
  if lower(rtrim(c.resource, '/')) <> lower(rtrim(p_resource, '/')) then return jsonb_build_object('ok', false, 'error', 'resource mismatch'); end if;
  if coalesce((select suspended from najm_profiles where id = c.user_id), false) then return jsonb_build_object('ok', false, 'error', 'account suspended'); end if;
  if p_at_hash !~ '^[0-9a-f]{64}$' or p_rt_hash !~ '^[0-9a-f]{64}$' then raise exception 'bad input'; end if;
  insert into najm_mcp_grants(user_id, client_hash, client_name, scopes, resource, at_hash, at_exp, rt_hash, rt_exp)
    values (c.user_id, c.client_hash, c.client_name, c.scopes, c.resource, p_at_hash, now() + interval '1 hour', p_rt_hash, now() + interval '30 days')
    returning id into g;
  -- at most 10 live connections per account (the oldest ends), and dead ones are cleared after 30 days
  update najm_mcp_grants set revoked_at = now(), revoked_by = 'cap'
    where id in (select id from najm_mcp_grants where user_id = c.user_id and revoked_at is null and rt_exp > now()
                 order by created_at desc offset 10);
  delete from najm_mcp_grants where user_id = c.user_id
    and ((revoked_at is not null and revoked_at < now() - interval '30 days') or (revoked_at is null and rt_exp < now() - interval '30 days'));
  return jsonb_build_object('ok', true, 'grant', g, 'scopes', to_jsonb(c.scopes));
end $$;

-- ───────────── 3. Refresh (rotation with reuse detection, server only) ─────────────
create or replace function najm_mcp_refresh(p_secret text, p_rt_hash text, p_client_hash text, p_new_at text, p_new_rt text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g najm_mcp_grants; graced boolean := false; endt timestamptz;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  if p_new_at !~ '^[0-9a-f]{64}$' or p_new_rt !~ '^[0-9a-f]{64}$' then raise exception 'bad input'; end if;
  select * into g from najm_mcp_grants where rt_hash = p_rt_hash for update;
  if g.id is null then
    select * into g from najm_mcp_grants where prev_hash = p_rt_hash for update;
    if g.id is null then return jsonb_build_object('ok', false, 'error', 'unknown refresh token'); end if;
    -- the token just rotated away, sent again within two minutes: an innocent retry. Anything later is reuse.
    if g.revoked_at is null and g.prev_at > now() - interval '2 minutes' and g.client_hash = p_client_hash then graced := true;
    else
      update najm_mcp_grants set revoked_at = coalesce(revoked_at, now()), revoked_by = coalesce(revoked_by, 'refresh_reuse') where id = g.id;
      return jsonb_build_object('ok', false, 'error', 'refresh token is no longer valid');
    end if;
  end if;
  if g.revoked_at is not null then return jsonb_build_object('ok', false, 'error', 'connection revoked'); end if;
  if g.client_hash <> p_client_hash then return jsonb_build_object('ok', false, 'error', 'client mismatch'); end if;
  if not graced and g.rt_exp < now() then return jsonb_build_object('ok', false, 'error', 'refresh token expired'); end if;
  endt := g.created_at + interval '90 days';
  if endt <= now() then return jsonb_build_object('ok', false, 'error', 'connection expired, connect again'); end if;
  if coalesce((select suspended from najm_profiles where id = g.user_id), false) then return jsonb_build_object('ok', false, 'error', 'account suspended'); end if;
  update najm_mcp_grants set
      at_hash = p_new_at, at_exp = least(now() + interval '1 hour', endt),
      rt_hash = p_new_rt, rt_exp = least(now() + interval '30 days', endt),
      prev_hash = case when graced then prev_hash else p_rt_hash end,
      prev_at = case when graced then prev_at else now() end
    where id = g.id;
  return jsonb_build_object('ok', true, 'grant', g.id, 'scopes', to_jsonb(g.scopes),
    'expires_in', greatest(60, extract(epoch from least(now() + interval '1 hour', endt) - now())::int));
end $$;

-- ───────────── 4. Every MCP request: check the access token and the rate (server only) ─────────────
create or replace function najm_mcp_auth(p_secret text, p_at_hash text, p_resource text, p_calls int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g najm_mcp_grants; lim constant int := 60;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  if p_at_hash is null or p_at_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into g from najm_mcp_grants where at_hash = p_at_hash;
  if g.id is null then return jsonb_build_object('status', 'invalid'); end if;
  if g.revoked_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if g.at_exp < now() or g.created_at + interval '90 days' < now() then return jsonb_build_object('status', 'expired'); end if;
  if lower(rtrim(g.resource, '/')) <> lower(rtrim(p_resource, '/')) then return jsonb_build_object('status', 'invalid'); end if;
  if coalesce((select suspended from najm_profiles where id = g.user_id), false) then return jsonb_build_object('status', 'suspended'); end if;
  if coalesce(p_calls, 0) > 0 then
    update najm_mcp_grants set
        win_count = case when win_start > now() - interval '1 minute' then win_count + p_calls else p_calls end,
        win_start = case when win_start > now() - interval '1 minute' then win_start else now() end,
        calls = calls + p_calls, last_used_at = now()
      where id = g.id returning * into g;
    if g.win_count > lim then
      return jsonb_build_object('status', 'rate', 'retry', greatest(1, ceil(extract(epoch from g.win_start + interval '1 minute' - now()))::int));
    end if;
  else
    update najm_mcp_grants set last_used_at = now() where id = g.id and (last_used_at is null or last_used_at < now() - interval '1 minute');
  end if;
  return jsonb_build_object('status', 'ok', 'grant', g.id, 'scopes', to_jsonb(g.scopes));
end $$;

-- ───────────── 5. Revoke by token (RFC 7009, server only) ─────────────
create or replace function najm_mcp_revoke_token(p_secret text, p_hash text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  update najm_mcp_grants set revoked_at = now(), revoked_by = 'client'
    where revoked_at is null and (at_hash = p_hash or rt_hash = p_hash or prev_hash = p_hash);
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke execute on function najm_mcp_exchange(text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function najm_mcp_refresh(text, text, text, text, text) from public, anon, authenticated;
revoke execute on function najm_mcp_auth(text, text, text, int) from public, anon, authenticated;
revoke execute on function najm_mcp_revoke_token(text, text) from public, anon, authenticated;
grant execute on function najm_mcp_exchange(text, text, text, text, text, text, text, text) to anon;
grant execute on function najm_mcp_refresh(text, text, text, text, text) to anon;
grant execute on function najm_mcp_auth(text, text, text, int) to anon;
grant execute on function najm_mcp_revoke_token(text, text) to anon;

-- ───────────── 6. The owner's own list and revoke (account page) ─────────────
create or replace function najm_mcp_mine()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'client', client_name, 'scopes', to_jsonb(scopes), 'created_at', created_at,
           'last_used_at', last_used_at, 'calls', calls, 'active', revoked_at is null and rt_exp > now() and created_at + interval '90 days' > now(),
           'revoked_at', revoked_at, 'ends_at', least(rt_exp, created_at + interval '90 days')) order by created_at desc), '[]'::jsonb)
    from najm_mcp_grants where user_id = auth.uid()
$$;
create or replace function najm_mcp_revoke_mine(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update najm_mcp_grants set revoked_at = now(), revoked_by = 'owner' where id = p_id and user_id = auth.uid() and revoked_at is null;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function najm_mcp_mine() from public, anon;
revoke execute on function najm_mcp_revoke_mine(uuid) from public, anon;
grant execute on function najm_mcp_mine() to authenticated;
grant execute on function najm_mcp_revoke_mine(uuid) to authenticated;

-- ───────────── 7. The tools (server only). The user comes from the connection, never from the caller. ─────────────
create or replace function najm_mcp_op(p_secret text, p_grant uuid, p_op text, p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g najm_mcp_grants; uid uuid; a jsonb := coalesce(p_args, '{}'::jsonb);
  pid uuid; p najm_projects; d najm_drafts; prof najm_profiles; res jsonb; n int; k text; v text;
  lim int; paid boolean; pl text; mem jsonb; h text; ofs int; len int; cost int; bal int; lbl text; tdraft boolean;
  kinds constant text[] := array['website', 'store', 'menu', 'booking', 'landing', 'app', 'system'];
begin
  if not najm_secret_ok(p_secret) then raise exception 'forbidden'; end if;
  select * into g from najm_mcp_grants where id = p_grant;
  if g.id is null or g.revoked_at is not null or g.created_at + interval '90 days' < now() then return jsonb_build_object('ok', false, 'error', 'AUTH'); end if;
  uid := g.user_id;
  select * into prof from najm_profiles where id = uid;
  if prof.id is null or coalesce(prof.suspended, false) then return jsonb_build_object('ok', false, 'error', 'AUTH'); end if;
  pl := najm_effective_plan(prof.plan, prof.plan_expires_at);
  paid := coalesce(prof.is_admin, false) or (pl is not null and pl <> 'free');
  -- writes need the write scope
  if p_op not in ('account', 'projects', 'project', 'html', 'events') and not ('najm.write' = any(g.scopes)) then
    return jsonb_build_object('ok', false, 'error', 'SCOPE');
  end if;
  if a ? 'project' then
    begin pid := (a->>'project')::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end;
    select * into p from najm_projects where id = pid and owner = uid;
    if p.id is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  end if;

  if p_op = 'account' then
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('name', prof.full_name, 'email', (select email from auth.users where id = uid),
      'company', prof.company, 'plan', pl, 'plan_expires_at', prof.plan_expires_at, 'stars', prof.credits,
      'projects', (select count(*) from najm_projects where owner = uid and archived_at is null)));

  elsif p_op = 'projects' then
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind, 'slug', slug, 'domain', domain, 'published', published,
             'built', html is not null, 'building', building_since is not null and building_since > now() - interval '15 minutes',
             'has_draft', exists (select 1 from najm_drafts dd where dd.project_id = x.id), 'archived', archived_at is not null,
             'updated_at', updated_at) order by updated_at desc), '[]'::jsonb)
      into res from najm_projects x where owner = uid and (archived_at is null or coalesce((a->>'archived')::boolean, false));
    return jsonb_build_object('ok', true, 'data', res);

  elsif p_op = 'project' then
    select * into d from najm_drafts where project_id = pid;
    return jsonb_build_object('ok', true, 'data', jsonb_build_object(
      'id', p.id, 'name', p.name, 'kind', p.kind, 'slug', p.slug, 'domain', p.domain, 'published', p.published, 'published_at', p.published_at,
      'description', left(coalesce(p.prompt, ''), 2000), 'memory', coalesce(p.memory, '{}'::jsonb), 'model', p.model,
      'html_chars', coalesce(length(p.html), 0), 'updated_at', p.updated_at, 'created_at', p.created_at,
      'building', p.building_since is not null and p.building_since > now() - interval '15 minutes', 'building_since', p.building_since,
      'draft', case when d.project_id is null then null else jsonb_build_object('chars', length(d.html), 'request', left(coalesce(d.prompt, ''), 400), 'updated_at', d.updated_at) end,
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'text', left(content, 1500), 'at', created_at) order by created_at), '[]'::jsonb)
                   from (select role, content, created_at from najm_messages where project_id = pid order by created_at desc limit 8) m),
      'versions', (select coalesce(jsonb_agg(jsonb_build_object('id', vs.id, 'label', vs.label, 'kind', vs.kind, 'at', vs.created_at) order by vs.created_at desc), '[]'::jsonb)
                   from (select vv.id, vv.label, vv.kind, vv.created_at from najm_versions vv where vv.project_id = pid order by vv.created_at desc limit 15) vs)));

  elsif p_op = 'html' then
    if coalesce((a->>'draft')::boolean, false) then
      select dd.html into h from najm_drafts dd where dd.project_id = pid;
      if h is null then return jsonb_build_object('ok', false, 'error', 'NO_DRAFT'); end if;
    else h := p.html;
    end if;
    if h is null then return jsonb_build_object('ok', false, 'error', 'NOT_BUILT'); end if;
    ofs := greatest(coalesce((a->>'offset')::int, 0), 0);
    len := least(greatest(coalesce((a->>'limit')::int, 40000), 1000), 60000);
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('total_chars', length(h), 'offset', ofs,
      'next_offset', case when ofs + len < length(h) then ofs + len end, 'html', substr(h, ofs + 1, len)));

  elsif p_op = 'events' then
    n := least(greatest(coalesce((a->>'limit')::int, 20), 1), 50);
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'type', type, 'status', status, 'total', total, 'data', data, 'at', created_at) order by created_at desc), '[]'::jsonb)
      into res from (select * from najm_events where project_id = pid and owner = uid
                       and (nullif(a->>'type', '') is null or type = a->>'type') order by created_at desc limit n) e;
    return jsonb_build_object('ok', true, 'data', res);

  elsif p_op = 'create' then
    k := left(trim(coalesce(a->>'name', '')), 80);
    if k = '' then return jsonb_build_object('ok', false, 'error', 'NAME'); end if;
    v := coalesce(nullif(a->>'kind', ''), 'website');
    if not (v = any(kinds)) then v := 'website'; end if;
    if (select count(*) from najm_projects where owner = uid and created_at > now() - interval '1 day') >= 20 then return jsonb_build_object('ok', false, 'error', 'TOO_MANY'); end if;
    insert into najm_projects(owner, name, prompt, kind) values (uid, k, left(coalesce(a->>'description', ''), 8000), v) returning * into p;
    insert into najm_mcp_log(grant_id, user_id, tool, project_id, status) values (g.id, uid, 'create', p.id, 'ok');
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind));

  elsif p_op = 'memory' then
    if jsonb_typeof(a->'set') <> 'object' then return jsonb_build_object('ok', false, 'error', 'BAD_INPUT'); end if;
    mem := coalesce(p.memory, '{}'::jsonb);
    for k, v in select key, value from jsonb_each_text(a->'set') loop
      k := left(trim(k), 60);
      if k = '' or k = 'import_refs' then continue; end if;
      if v is null or trim(v) = '' then mem := mem - k; else mem := mem || jsonb_build_object(k, left(v, 2000)); end if;
    end loop;
    if (select count(*) from jsonb_object_keys(mem)) > 40 or length(mem::text) > 30000 then return jsonb_build_object('ok', false, 'error', 'TOO_BIG'); end if;
    update najm_projects set memory = mem where id = pid;
    return jsonb_build_object('ok', true, 'data', mem);

  elsif p_op = 'build_start' then
    if p.building_since is not null and p.building_since > now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'error', 'BUSY'); end if;
    if (select count(*) from najm_projects where owner = uid and id <> pid and building_since > now() - interval '15 minutes') >= 2 then return jsonb_build_object('ok', false, 'error', 'BUSY_ACCOUNT'); end if;
    -- building through Claude is for paid plans (free accounts get their one starter design inside Najm)
    if not paid then return jsonb_build_object('ok', false, 'error', 'PLAN_REQUIRED'); end if;
    if p.html is null and not coalesce(prof.is_admin, false) then
      lim := case pl when 'start' then 1 when 'pro' then 1 when 'business' then 5 end;
      if lim is not null and (select count(*) from najm_projects where owner = uid and html is not null and archived_at is null and id <> pid) >= lim then
        return jsonb_build_object('ok', false, 'error', 'SITE_LIMIT', 'limit', lim);
      end if;
    end if;
    cost := greatest(coalesce((a->>'min_stars')::int, 30), 1);
    if prof.credits < cost then return jsonb_build_object('ok', false, 'error', 'NO_STARS', 'stars', prof.credits, 'needed', cost); end if;
    -- at most 12 builds an hour per connection
    update najm_mcp_grants set
        build_count = case when build_win_start > now() - interval '1 hour' then build_count + 1 else 1 end,
        build_win_start = case when build_win_start > now() - interval '1 hour' then build_win_start else now() end
      where id = g.id returning * into g;
    if g.build_count > 12 then return jsonb_build_object('ok', false, 'error', 'RATE_BUILDS'); end if;
    select * into d from najm_drafts where project_id = pid;
    tdraft := p.html is not null and (p.published or d.project_id is not null);
    update najm_projects set building_since = now(), model = coalesce(nullif(a->>'model', ''), model) where id = pid returning * into p;
    insert into najm_messages(project_id, owner, role, content) values (pid, uid, 'user', '[Claude] ' || left(coalesce(a->>'request', ''), 6000));
    insert into najm_mcp_log(grant_id, user_id, tool, project_id, status) values (g.id, uid, 'build', pid, 'start');
    return jsonb_build_object('ok', true, 'data', jsonb_build_object(
      'id', p.id, 'name', p.name, 'kind', p.kind, 'prompt', p.prompt, 'memory', coalesce(p.memory, '{}'::jsonb), 'published', p.published,
      'base_html', case when tdraft and d.project_id is not null then d.html else p.html end, 'to_draft', tdraft,
      'building_since', p.building_since, 'phone', prof.phone, 'plan', pl, 'paid', paid, 'is_admin', coalesce(prof.is_admin, false),
      'stars', prof.credits, 'brain', coalesce(p.brain, '{}'::jsonb)));

  elsif p_op = 'build_finish' then
    -- the run is ours only while building_since is the value build_start set; a stop in the app clears it
    if p.building_since is null or p.building_since <> nullif(a->>'building_since', '')::timestamptz then
      return jsonb_build_object('ok', false, 'error', 'CANCELLED');
    end if;
    h := a->>'html';
    if h is null or length(h) < 200 or not coalesce((a->>'success')::boolean, false) then
      update najm_projects set building_since = null where id = pid;
      insert into najm_messages(project_id, owner, role, content) values (pid, uid, 'assistant',
        '[Claude] ' || coalesce(nullif(a->>'note', ''), 'تعذّر تنفيذ الطلب هذه المرة، ولم يتغيّر موقعك ولم تُخصم أي نجوم.'));
      insert into najm_mcp_log(grant_id, user_id, tool, project_id, status) values (g.id, uid, 'build', pid, 'failed');
      return jsonb_build_object('ok', true, 'data', jsonb_build_object('saved', false));
    end if;
    lbl := left(coalesce(nullif(trim(a->>'label'), ''), case when p.html is null then 'بناء' else 'تعديل' end), 140);
    select * into d from najm_drafts where project_id = pid for update;
    tdraft := p.html is not null and (p.published or d.project_id is not null);
    if tdraft then
      if d.project_id is null then
        insert into najm_drafts(project_id, html, prompt, created_by, base_at, created_at, updated_at) values (pid, h, lbl, uid, p.updated_at, now(), now());
      else
        update najm_drafts set html = h, prompt = right(concat_ws(' · ', nullif(d.prompt, ''), lbl), 400), created_by = uid, updated_at = now() where project_id = pid;
      end if;
      update najm_projects set building_since = null where id = pid;
    else
      if p.html is not null and not exists (select 1 from najm_versions where project_id = pid) then
        insert into najm_versions(project_id, owner, html, label, kind) values (pid, uid, p.html, 'النسخة السابقة', 'base');
      end if;
      update najm_projects set html = h, updated_at = now(), building_since = null where id = pid;
      insert into najm_versions(project_id, owner, html, label, kind) values (pid, uid, h, lbl, case when p.html is null then 'build' else 'edit' end);
      delete from najm_versions where id in (select id from najm_versions where project_id = pid order by created_at desc offset 60);
    end if;
    -- pay what the run used, never more than the balance
    cost := least(greatest(coalesce((a->>'stars')::int, 0), 0), 20000);
    select credits into bal from najm_profiles where id = uid for update;
    cost := least(cost, greatest(bal, 0));
    if cost > 0 then
      update najm_profiles set credits = credits - cost where id = uid returning credits into bal;
      insert into najm_credit_log(user_id, delta, reason) values (uid, -cost, 'claude ' || case when p.html is null then 'build ' else 'edit ' end || pid || ' ' || coalesce(a->>'model', ''));
    end if;
    insert into najm_messages(project_id, owner, role, content) values (pid, uid, 'assistant',
      '[Claude] ' || coalesce(nullif(a->>'note', ''), 'تم.') || case when tdraft then E'\n\nحُفظ التعديل مسودةً، وموقعك المنشور لم يتغيّر حتى تعتمدها.' else '' end
      || E'\n\nالكلفة: ' || cost || ' نجمة');
    insert into najm_mcp_log(grant_id, user_id, tool, project_id, status) values (g.id, uid, 'build', pid, case when tdraft then 'draft' else 'live' end);
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('saved', true, 'as_draft', tdraft, 'stars', cost, 'stars_left', bal));

  elsif p_op = 'draft_apply' then
    select * into d from najm_drafts where project_id = pid for update;
    if d.project_id is null then return jsonb_build_object('ok', false, 'error', 'NO_DRAFT'); end if;
    if p.building_since is not null and p.building_since > now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'error', 'BUSY'); end if;
    if not coalesce((a->>'force')::boolean, false) and d.base_at is not null and p.updated_at > d.base_at + interval '1 second' then
      return jsonb_build_object('ok', false, 'error', 'STALE');
    end if;
    if p.html is not null and not exists (select 1 from najm_versions where project_id = pid) then
      insert into najm_versions(project_id, owner, html, label, kind) values (pid, uid, p.html, 'النسخة السابقة', 'base');
    end if;
    update najm_projects set html = d.html, updated_at = now() where id = pid;
    insert into najm_versions(project_id, owner, html, label, kind) values (pid, uid, d.html, left('اعتماد مسودة: ' || coalesce(nullif(trim(d.prompt), ''), 'تعديل'), 160), 'draft');
    delete from najm_drafts where project_id = pid;
    delete from najm_versions where id in (select id from najm_versions where project_id = pid order by created_at desc offset 60);
    insert into najm_mcp_log(grant_id, user_id, tool, project_id, status) values (g.id, uid, 'draft_apply', pid, 'ok');
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('applied', true, 'published', p.published));

  elsif p_op = 'restore' then
    select vv.html into h from najm_versions vv where vv.id = (a->>'version')::bigint and vv.project_id = pid;
    if h is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
    if p.building_since is not null and p.building_since > now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'error', 'BUSY'); end if;
    if p.published then
      insert into najm_drafts(project_id, html, prompt, created_by, base_at, created_at, updated_at)
        values (pid, h, 'استعادة نسخة سابقة', uid, p.updated_at, now(), now())
        on conflict (project_id) do update set html = excluded.html, prompt = excluded.prompt, created_by = excluded.created_by, base_at = excluded.base_at, updated_at = now();
      return jsonb_build_object('ok', true, 'data', jsonb_build_object('as_draft', true));
    end if;
    update najm_projects set html = h, updated_at = now() where id = pid;
    insert into najm_versions(project_id, owner, html, label, kind) values (pid, uid, h, 'استعادة نسخة سابقة', 'restore');
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('as_draft', false));

  elsif p_op = 'unpublish' then
    update najm_projects set published = false, published_at = null where id = pid;
    insert into najm_mcp_log(grant_id, user_id, tool, project_id, status) values (g.id, uid, 'unpublish', pid, 'ok');
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('published', false));
  end if;
  return jsonb_build_object('ok', false, 'error', 'UNKNOWN_OP');
end $$;
revoke execute on function najm_mcp_op(text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function najm_mcp_op(text, uuid, text, jsonb) to anon;
