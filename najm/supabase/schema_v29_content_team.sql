-- Najm v29: published blog, team roles.
-- Run once in the Supabase SQL editor. Safe to run again.

------------------------------------------------------------------------
-- 1. Blog: articles from the content tools published on the site
------------------------------------------------------------------------
create table if not exists public.najm_posts (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[^/?#\s]{1,90}$'),
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) <= 30000),
  excerpt text not null default '' check (char_length(excerpt) <= 400),
  image text check (image is null or image ~ '^https://'),
  source text, -- which generated article it came from: "<najm_content id>:<index>"
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, slug)
);
create index if not exists najm_posts_project on public.najm_posts(project_id, published_at desc);
create unique index if not exists najm_posts_source on public.najm_posts(project_id, source) where source is not null;
alter table public.najm_posts enable row level security;
drop policy if exists najm_posts_owner_all on public.najm_posts;
create policy najm_posts_owner_all on public.najm_posts for all
  using (owner = auth.uid() and najm_owns(project_id))
  with check (owner = auth.uid() and najm_owns(project_id));

-- Publishes (or updates) one article. The slug is made unique within the project.
create or replace function public.najm_publish_post(p_project uuid, p_title text, p_body text, p_image text, p_source text, p_slug text)
returns text language plpgsql security definer set search_path = public as $$
declare base text; s text; n int := 1; existing bigint; ex text;
begin
  if not najm_owns(p_project) then raise exception 'NOT_FOUND'; end if;
  if coalesce(trim(p_title), '') = '' or coalesce(trim(p_body), '') = '' then raise exception 'EMPTY'; end if;
  if (select count(*) from najm_posts where project_id = p_project) >= 500 then raise exception 'LIMIT'; end if;
  base := left(regexp_replace(lower(trim(coalesce(p_slug, ''))), '[/?#%\s]+', '-', 'g'), 80);
  base := trim(both '-' from base);
  if base = '' then base := 'post'; end if;
  ex := left(trim(regexp_replace(p_body, '\s+', ' ', 'g')), 220);
  if p_source is not null then
    select id, slug into existing, s from najm_posts where project_id = p_project and source = p_source;
    if existing is not null then
      update najm_posts set title = left(trim(p_title), 200), body = left(p_body, 30000), excerpt = ex,
        image = case when p_image ~ '^https://' then p_image else image end, updated_at = now() where id = existing;
      return s;
    end if;
  end if;
  s := base;
  while exists(select 1 from najm_posts where project_id = p_project and slug = s) loop
    n := n + 1; s := left(base, 76) || '-' || n;
  end loop;
  insert into najm_posts(project_id, owner, slug, title, body, excerpt, image, source)
  values (p_project, auth.uid(), s, left(trim(p_title), 200), left(p_body, 30000), ex, case when p_image ~ '^https://' then p_image end, p_source);
  return s;
end $$;
revoke all on function public.najm_publish_post(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.najm_publish_post(uuid, text, text, text, text, text) to authenticated;

-- Public reading for the published site only.
create or replace function public.najm_site_posts(p_slug text)
returns table(slug text, title text, excerpt text, image text, published_at timestamptz)
language sql stable security definer set search_path = public as $$
  select po.slug, po.title, po.excerpt, po.image, po.published_at
  from najm_posts po join najm_projects pr on pr.id = po.project_id
  where pr.slug = lower(p_slug) and pr.published and pr.archived_at is null
  order by po.published_at desc limit 200
$$;
create or replace function public.najm_site_post(p_slug text, p_post text)
returns table(slug text, title text, body text, excerpt text, image text, published_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select po.slug, po.title, po.body, po.excerpt, po.image, po.published_at, po.updated_at
  from najm_posts po join najm_projects pr on pr.id = po.project_id
  where pr.slug = lower(p_slug) and pr.published and pr.archived_at is null and po.slug = p_post
  limit 1
$$;
grant execute on function public.najm_site_posts(text) to anon, authenticated;
grant execute on function public.najm_site_post(text, text) to anon, authenticated;

------------------------------------------------------------------------
-- 2. Team roles: editor (builder), orders (orders and bookings only), viewer (view only)
------------------------------------------------------------------------
alter table public.najm_members add column if not exists role text not null default 'editor';
alter table public.najm_members drop constraint if exists najm_members_role_chk;
alter table public.najm_members add constraint najm_members_role_chk check (role in ('editor', 'orders', 'viewer'));
update public.najm_members set role = 'editor' where role is null;

-- The signed-in user's role in a project they were invited to (null when not a member).
create or replace function public.najm_member_role(p_project uuid)
returns text language sql stable security definer set search_path = public as $$
  select m.role from najm_members m where m.project_id = p_project
    and m.email = lower(coalesce(auth.jwt() ->> 'email', '')) and m.email <> '' limit 1
$$;
-- Members who may change the site (the old meaning of najm_member_of).
create or replace function public.najm_member_edits(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(najm_member_role(p_project) = 'editor', false)
$$;
grant execute on function public.najm_member_role(uuid) to authenticated;
grant execute on function public.najm_member_edits(uuid) to authenticated;

-- Writing to the project, its chat and its versions is for editors only. Reading stays open to every member.
drop policy if exists najm_projects_member_upd on public.najm_projects;
create policy najm_projects_member_upd on public.najm_projects for update using (najm_member_edits(id)) with check (najm_member_edits(id));
drop policy if exists najm_messages_member_ins on public.najm_messages;
create policy najm_messages_member_ins on public.najm_messages for insert with check (owner = auth.uid() and najm_member_edits(project_id));
drop policy if exists najm_versions_member_ins on public.najm_versions;
create policy najm_versions_member_ins on public.najm_versions for insert with check (owner = auth.uid() and najm_member_edits(project_id));

-- Spending the owner's stars: owner or editor only.
create or replace function public.najm_consume_for(p_project uuid, p_cost integer, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
declare left_ int; before_ int; payer uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_cost <= 0 or p_cost > 5000 then raise exception 'bad cost'; end if;
  select owner into payer from najm_projects where id = p_project;
  if payer is null or not (payer = auth.uid() or najm_member_edits(p_project)) then raise exception 'forbidden'; end if;
  select credits into before_ from najm_profiles where id = payer;
  update najm_profiles set credits = greatest(credits - p_cost, 0) where id = payer returning credits into left_;
  insert into najm_credit_log(user_id, delta, reason) values (payer, -p_cost, p_reason);
  if before_ >= 400 and left_ < 400 then
    perform najm_notify(payer, 'balance', 'رصيدك من النجوم منخفض', 'بقي في رصيدك ' || left_ || ' نجمة. اشحن رصيدك لتكمل العمل دون توقف.', '/billing?mode=pack');
  end if;
  return left_;
end $$;

-- The owner's plan as seen by a member, now with the member's role.
create or replace function public.najm_payer(p_project uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare pr najm_projects; pf najm_profiles;
begin
  select * into pr from najm_projects where id = p_project;
  if pr.id is null or not (pr.owner = auth.uid() or najm_member_of(p_project)) then return null; end if;
  select * into pf from najm_profiles where id = pr.owner;
  return json_build_object('credits', pf.credits, 'plan', pf.plan, 'plan_expires_at', pf.plan_expires_at, 'is_admin', pf.is_admin,
    'member', pr.owner <> auth.uid(), 'role', case when pr.owner = auth.uid() then 'owner' else coalesce(najm_member_role(p_project), 'editor') end);
end $$;

-- Invite with a role. Replaces the two-argument version (callers that send no role get 'editor').
drop function if exists public.najm_invite_member(uuid, text);
create or replace function public.najm_invite_member(p_project uuid, p_email text, p_role text default 'editor')
returns text language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); r text := coalesce(p_role, 'editor'); pr najm_projects; pf najm_profiles; n int; target uuid;
begin
  select * into pr from najm_projects where id = p_project and owner = auth.uid();
  if pr.id is null then raise exception 'NOT_FOUND'; end if;
  if r not in ('editor', 'orders', 'viewer') then raise exception 'BAD_ROLE'; end if;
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
      'أُضفت عضواً في مشروع «' || pr.name || '» ' || case r when 'orders' then 'لمتابعة الطلبات والحجوزات.' when 'viewer' then 'للاطلاع على المشروع.' else 'لتعديله في المنشئ.' end || ' تجده ضمن مشاريعك.',
      case r when 'orders' then '/p/' || p_project || '/orders' when 'viewer' then '/p/' || p_project || '/view' else '/build/' || p_project end);
    return 'notified';
  end if;
  return 'pending';
end $$;
revoke all on function public.najm_invite_member(uuid, text, text) from public, anon;
grant execute on function public.najm_invite_member(uuid, text, text) to authenticated;

-- The owner changes a member's role.
create or replace function public.najm_set_member_role(p_member bigint, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role not in ('editor', 'orders', 'viewer') then raise exception 'BAD_ROLE'; end if;
  update najm_members set role = p_role where id = p_member and owner = auth.uid() and najm_owns(project_id);
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;
revoke all on function public.najm_set_member_role(bigint, text) from public, anon;
grant execute on function public.najm_set_member_role(bigint, text) to authenticated;

-- Orders members see the orders, bookings, messages and reviews (never visits).
drop policy if exists najm_events_member_sel on public.najm_events;
create policy najm_events_member_sel on public.najm_events for select
  using (najm_member_role(project_id) = 'orders' and type in ('order', 'booking', 'contact', 'whatsapp', 'review'));

-- Orders members mark an order or booking done (or back to new). Nothing else on the row changes.
create or replace function public.najm_member_event_status(p_event bigint, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare ev najm_events;
begin
  if p_status not in ('new', 'done') then raise exception 'BAD_STATUS'; end if;
  select * into ev from najm_events where id = p_event;
  if ev.id is null or not (ev.owner = auth.uid() or najm_member_role(ev.project_id) = 'orders') then raise exception 'NOT_FOUND'; end if;
  update najm_events set status = p_status where id = p_event;
end $$;
revoke all on function public.najm_member_event_status(bigint, text) from public, anon;
grant execute on function public.najm_member_event_status(bigint, text) to authenticated;

-- Drafts (v25): only owners and editors write them or apply them.
drop policy if exists najm_drafts_ins on najm_drafts;
drop policy if exists najm_drafts_upd on najm_drafts;
drop policy if exists najm_drafts_del on najm_drafts;
create policy najm_drafts_ins on najm_drafts for insert with check ((najm_owns(project_id) or najm_member_edits(project_id)) and created_by = auth.uid());
create policy najm_drafts_upd on najm_drafts for update using (najm_owns(project_id) or najm_member_edits(project_id)) with check ((najm_owns(project_id) or najm_member_edits(project_id)) and created_by = auth.uid());
create policy najm_drafts_del on najm_drafts for delete using (najm_owns(project_id) or najm_member_edits(project_id));
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.najm_draft_apply(uuid, boolean)'::regprocedure);
  d := replace(d, 'if uid is null or not (najm_owns(p_project) or najm_member_of(p_project)) then', 'if uid is null or not (najm_owns(p_project) or najm_member_edits(p_project)) then');
  execute d;
end $do$;
