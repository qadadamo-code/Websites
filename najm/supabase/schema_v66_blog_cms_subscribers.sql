-- v66: blog CMS (categories, drafts, review, scheduled publishing), site subscribers with consent and unsubscribe,
-- and a slow-query view for the platform owner.
-- Additive only: existing posts stay live and keep their dates.

------------------------------------------------------------------------
-- 1. Blog posts: category, status and scheduled time
------------------------------------------------------------------------
alter table public.najm_posts add column if not exists category text;
alter table public.najm_posts add column if not exists status text not null default 'live';
alter table public.najm_posts drop constraint if exists najm_posts_category_chk;
alter table public.najm_posts add constraint najm_posts_category_chk check (category is null or char_length(category) between 1 and 40);
alter table public.najm_posts drop constraint if exists najm_posts_status_chk;
alter table public.najm_posts add constraint najm_posts_status_chk check (status in ('live', 'draft', 'review'));

-- Owner sets a post's category, status and publish time (a future time schedules it).
create or replace function public.najm_post_meta(p_id bigint, p_category text, p_status text, p_publish_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from najm_posts where id = p_id;
  if pid is null or not najm_owns(pid) then raise exception 'NOT_FOUND'; end if;
  if p_status not in ('live', 'draft', 'review') then raise exception 'BAD_STATUS'; end if;
  if p_publish_at is not null and p_publish_at > now() + interval '366 days' then raise exception 'BAD_DATE'; end if;
  update najm_posts set
    category = nullif(left(trim(coalesce(p_category, '')), 40), ''),
    status = p_status,
    published_at = coalesce(p_publish_at, published_at),
    updated_at = now()
  where id = p_id;
end $$;
revoke all on function public.najm_post_meta(bigint, text, text, timestamptz) from public, anon;
grant execute on function public.najm_post_meta(bigint, text, text, timestamptz) to authenticated;

-- Public reading: only live posts whose time has come.
drop function if exists public.najm_site_posts(text);
create function public.najm_site_posts(p_slug text)
returns table(slug text, title text, excerpt text, image text, published_at timestamptz, category text)
language sql stable security definer set search_path = public as $$
  select po.slug, po.title, po.excerpt, po.image, po.published_at, po.category
  from najm_posts po join najm_projects pr on pr.id = po.project_id
  where pr.slug = lower(p_slug) and pr.published and pr.archived_at is null
    and po.status = 'live' and po.published_at <= now()
  order by po.published_at desc limit 200
$$;
drop function if exists public.najm_site_post(text, text);
create function public.najm_site_post(p_slug text, p_post text)
returns table(slug text, title text, body text, excerpt text, image text, published_at timestamptz, updated_at timestamptz, category text)
language sql stable security definer set search_path = public as $$
  select po.slug, po.title, po.body, po.excerpt, po.image, po.published_at, po.updated_at, po.category
  from najm_posts po join najm_projects pr on pr.id = po.project_id
  where pr.slug = lower(p_slug) and pr.published and pr.archived_at is null and po.slug = p_post
    and po.status = 'live' and po.published_at <= now()
  limit 1
$$;
grant execute on function public.najm_site_posts(text) to anon, authenticated;
grant execute on function public.najm_site_post(text, text) to anon, authenticated;

------------------------------------------------------------------------
-- 2. Site subscribers: explicit consent, one-click unsubscribe by token
------------------------------------------------------------------------
create table if not exists public.najm_subscribers (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  email text not null check (char_length(email) between 5 and 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  consent text not null check (char_length(consent) between 5 and 400),
  source text not null default 'blog' check (char_length(source) <= 40),
  token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  unique (project_id, email)
);
create index if not exists najm_subscribers_project on public.najm_subscribers(project_id, created_at desc);
alter table public.najm_subscribers enable row level security;
drop policy if exists najm_subscribers_owner_read on public.najm_subscribers;
create policy najm_subscribers_owner_read on public.najm_subscribers for select using (najm_owns(project_id));
drop policy if exists najm_subscribers_owner_delete on public.najm_subscribers;
create policy najm_subscribers_owner_delete on public.najm_subscribers for delete using (najm_owns(project_id));
revoke insert, update on public.najm_subscribers from anon, authenticated;

-- Called by the server route only (rate limited there). Returns 'ok' or 'NOT_FOUND'/'LIMIT'.
create or replace function public.najm_site_subscribe(p_secret text, p_slug text, p_email text, p_consent text, p_source text)
returns text language plpgsql security definer set search_path = public as $$
declare pid uuid; em text := lower(trim(coalesce(p_email, '')));
begin
  if not najm_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  select id into pid from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if pid is null then return 'NOT_FOUND'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(em) > 200 then return 'BAD_EMAIL'; end if;
  if (select count(*) from najm_subscribers where project_id = pid) >= 20000 then return 'LIMIT'; end if;
  insert into najm_subscribers(project_id, email, consent, source)
  values (pid, em, left(coalesce(nullif(trim(p_consent), ''), 'consent'), 400), left(coalesce(nullif(trim(p_source), ''), 'blog'), 40))
  on conflict (project_id, email) do update set unsubscribed_at = null, consent = excluded.consent, created_at = case when najm_subscribers.unsubscribed_at is null then najm_subscribers.created_at else now() end;
  return 'ok';
end $$;
revoke all on function public.najm_site_subscribe(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.najm_site_subscribe(text, text, text, text, text) to anon;

-- Unsubscribe by the token in the link. Returns the site name, or null when the token is unknown.
create or replace function public.najm_site_unsubscribe(p_secret text, p_token uuid)
returns text language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  update najm_subscribers s set unsubscribed_at = coalesce(s.unsubscribed_at, now())
  from najm_projects p where s.token = p_token and p.id = s.project_id
  returning p.name into nm;
  return nm;
end $$;
revoke all on function public.najm_site_unsubscribe(text, uuid) from public, anon, authenticated;
grant execute on function public.najm_site_unsubscribe(text, uuid) to anon;

------------------------------------------------------------------------
-- 3. Slow queries for the platform owner (normalised statements, no parameter values)
------------------------------------------------------------------------
create or replace function public.najm_admin_slow_queries(p_limit int default 20)
returns table(query text, calls bigint, mean_ms numeric, max_ms numeric, total_ms numeric, rows_per_call numeric)
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if coalesce(najm_admin_role(), '') <> 'owner' then raise exception 'FORBIDDEN'; end if;
  return query
    select left(regexp_replace(s.query, '\s+', ' ', 'g'), 400), s.calls,
      round(s.mean_exec_time::numeric, 1), round(s.max_exec_time::numeric, 1), round(s.total_exec_time::numeric, 0),
      round(s.rows::numeric / greatest(s.calls, 1), 1)
    from extensions.pg_stat_statements s
    where s.calls >= 3 and s.query !~* '^\s*(begin|commit|set |show |select pg_|with .*pg_stat)' and s.query ~* 'najm_'
    order by s.mean_exec_time desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50);
end $$;
revoke all on function public.najm_admin_slow_queries(int) from public, anon;
grant execute on function public.najm_admin_slow_queries(int) to authenticated;
