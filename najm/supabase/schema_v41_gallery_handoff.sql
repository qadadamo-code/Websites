-- v41 (11 Dec 2026): community template gallery and project handoff (for agencies).
-- Gallery: an owner on a paid plan offers a copy of a design as a template; the Najm team reviews it before it
-- shows publicly; anyone signed in can start a new project from it for free. Handoff: an owner hands a project to a
-- client's account; the client accepts, becomes the owner, and the agency can keep editor access.

create table if not exists public.najm_gallery (
  id bigint generated always as identity primary key,
  project_id uuid references public.najm_projects(id) on delete set null,
  owner uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'other' check (category in ('food', 'health', 'beauty', 'shop', 'services', 'education', 'realestate', 'other')),
  kind text not null default 'website',
  html text not null,
  status text not null default 'pending' check (status in ('pending', 'live', 'hidden')),
  uses integer not null default 0,
  note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists najm_gallery_live on public.najm_gallery(status, uses desc);
alter table public.najm_gallery enable row level security;
drop policy if exists najm_gallery_mine on public.najm_gallery;
create policy najm_gallery_mine on public.najm_gallery for select to authenticated using (owner = (select auth.uid()));

create or replace function public.najm_gallery_submit(p_project uuid, p_title text, p_desc text, p_cat text) returns bigint
language plpgsql security definer set search_path = public as $$
declare pr najm_projects; pf najm_profiles; v bigint;
begin
  select * into pr from najm_projects where id = p_project and owner = auth.uid() and html is not null and archived_at is null;
  if pr.id is null then raise exception 'NOT_FOUND'; end if;
  select * into pf from najm_profiles where id = auth.uid();
  if not (coalesce(pf.is_admin, false) or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  if length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'TITLE'; end if;
  if (select count(*) from najm_gallery where owner = auth.uid() and status <> 'hidden') >= 10 then raise exception 'LIMIT'; end if;
  if length(pr.html) > 600000 then raise exception 'TOO_BIG'; end if;
  insert into najm_gallery(project_id, owner, title, description, category, kind, html)
  values (pr.id, auth.uid(), left(btrim(p_title), 80), left(btrim(coalesce(p_desc, '')), 400), case when p_cat in ('food', 'health', 'beauty', 'shop', 'services', 'education', 'realestate') then p_cat else 'other' end, pr.kind, pr.html)
  returning id into v;
  perform najm_notify(id, 'admin', 'قالب جديد للمراجعة', left(btrim(p_title), 100), '/admin?tab=projects') from najm_profiles where is_admin;
  return v;
end $$;
revoke all on function public.najm_gallery_submit(uuid, text, text, text) from public, anon;
grant execute on function public.najm_gallery_submit(uuid, text, text, text) to authenticated;

-- Public list (no page code), most used first.
create or replace function public.najm_gallery_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'description', g.description, 'category', g.category, 'kind', g.kind, 'uses', g.uses,
    'by', coalesce(nullif(split_part(f.full_name, ' ', 1), ''), 'نجم')) order by g.uses desc, g.id desc), '[]'::jsonb)
  from najm_gallery g left join najm_profiles f on f.id = g.owner where g.status = 'live'
$$;
grant execute on function public.najm_gallery_list() to anon, authenticated;

-- The page of one live template (for the preview), or of one's own / any for admins.
create or replace function public.najm_gallery_html(p_id bigint) returns text
language sql stable security definer set search_path = public as $$
  select html from najm_gallery where id = p_id and (status = 'live' or owner = auth.uid() or najm_admin_can(array['support']))
$$;
grant execute on function public.najm_gallery_html(bigint) to anon, authenticated;

-- Start a new project from a live template (free). Returns the new project id.
create or replace function public.najm_gallery_use(p_id bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare g najm_gallery; v uuid;
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  select * into g from najm_gallery where id = p_id and status = 'live';
  if g.id is null then raise exception 'NOT_FOUND'; end if;
  insert into najm_projects(owner, name, kind, html, prompt) values (auth.uid(), left(g.title, 80), g.kind, g.html, 'بدأ من قالب «' || g.title || '» في معرض نجم') returning id into v;
  update najm_gallery set uses = uses + 1 where id = g.id;
  return v;
end $$;
revoke all on function public.najm_gallery_use(bigint) from public, anon;
grant execute on function public.najm_gallery_use(bigint) to authenticated;

create or replace function public.najm_gallery_withdraw(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update najm_gallery set status = 'hidden' where id = p_id and owner = auth.uid();
  return found;
end $$;
revoke all on function public.najm_gallery_withdraw(bigint) from public, anon;
grant execute on function public.najm_gallery_withdraw(bigint) to authenticated;

-- Admin review: live or hidden, with an optional note to the author.
create or replace function public.najm_admin_gallery(p_id bigint, p_status text, p_note text) returns boolean
language plpgsql security definer set search_path = public as $$
declare g najm_gallery;
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  if p_status not in ('live', 'hidden', 'pending') then raise exception 'bad value'; end if;
  update najm_gallery set status = p_status, note = nullif(left(coalesce(p_note, ''), 300), ''), reviewed_at = now() where id = p_id returning * into g;
  if g.id is null then return false; end if;
  insert into najm_admin_log(action, target, detail) values ('gallery', p_id::text, p_status);
  perform najm_notify(g.owner, 'info', case when p_status = 'live' then 'نُشر قالبك في معرض نجم' else 'لم يُنشر قالبك في المعرض' end,
    left(g.title || coalesce(' · ' || nullif(p_note, ''), ''), 200), '/templates');
  return true;
end $$;
revoke all on function public.najm_admin_gallery(bigint, text, text) from public, anon;
grant execute on function public.najm_admin_gallery(bigint, text, text) to authenticated;

create or replace function public.najm_admin_gallery_queue() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when najm_admin_can(array['support']) then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'description', description, 'category', category, 'status', status, 'uses', uses, 'created_at', created_at) order by (status = 'pending') desc, id desc)
    from (select * from najm_gallery order by id desc limit 100) q), '[]'::jsonb) end
$$;
revoke all on function public.najm_admin_gallery_queue() from public, anon;
grant execute on function public.najm_admin_gallery_queue() to authenticated;

-- Handoff --------------------------------------------------------------------------------------------------
create table if not exists public.najm_transfers (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_email text not null,
  keep_access boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  done_at timestamptz
);
create unique index if not exists najm_transfers_one_open on public.najm_transfers(project_id) where status = 'pending';
alter table public.najm_transfers enable row level security;
drop policy if exists najm_transfers_parties on public.najm_transfers;
create policy najm_transfers_parties on public.najm_transfers for select to authenticated using (
  from_user = (select auth.uid()) or to_email = lower(coalesce((select auth.jwt()) ->> 'email', '')));

-- The member guard keeps non-owners from changing project fields; a handoff being accepted is allowed through.
create or replace function public.najm_member_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare h text; u timestamptz; b timestamptz; m text;
begin
  if auth.uid() is not null and auth.uid() <> old.owner and not najm_is_admin() and coalesce(current_setting('najm.transfer', true), '') <> old.id::text then
    h := new.html; u := new.updated_at; b := new.building_since; m := new.model;
    new := old;
    new.html := h; new.updated_at := u; new.building_since := b; new.model := m;
  end if;
  return new;
end $$;

create or replace function public.najm_transfer_start(p_project uuid, p_email text, p_keep boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, ''))); pr najm_projects; target uuid;
begin
  select * into pr from najm_projects where id = p_project and owner = auth.uid();
  if pr.id is null then raise exception 'NOT_FOUND'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'BAD_EMAIL'; end if;
  if e = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'SELF'; end if;
  update najm_transfers set status = 'cancelled', done_at = now() where project_id = p_project and status = 'pending';
  insert into najm_transfers(project_id, from_user, to_email, keep_access) values (p_project, auth.uid(), e, coalesce(p_keep, true));
  select id into target from auth.users where lower(email) = e limit 1;
  if target is not null then
    perform najm_notify(target, 'info', 'مشروع بانتظار قبولك', 'يريد صاحب مشروع «' || pr.name || '» نقل ملكيته إليك. افتح لوحة مشاريعك لقبوله أو رفضه.', '/dashboard');
    return 'notified';
  end if;
  return 'pending';
end $$;
revoke all on function public.najm_transfer_start(uuid, text, boolean) from public, anon;
grant execute on function public.najm_transfer_start(uuid, text, boolean) to authenticated;

create or replace function public.najm_transfer_cancel(p_project uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update najm_transfers set status = 'cancelled', done_at = now() where project_id = p_project and from_user = auth.uid() and status = 'pending';
  return found;
end $$;
revoke all on function public.najm_transfer_cancel(uuid) from public, anon;
grant execute on function public.najm_transfer_cancel(uuid) to authenticated;

-- Handoffs waiting for the signed-in user.
create or replace function public.najm_transfers_incoming() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'project', p.name, 'from', coalesce(nullif(f.full_name, ''), 'صاحب المشروع'), 'keep_access', t.keep_access, 'created_at', t.created_at) order by t.id desc), '[]'::jsonb)
  from najm_transfers t join najm_projects p on p.id = t.project_id left join najm_profiles f on f.id = t.from_user
  where t.status = 'pending' and t.expires_at > now() and t.to_email = lower(coalesce(auth.jwt() ->> 'email', '')) and t.to_email <> ''
$$;
revoke all on function public.najm_transfers_incoming() from public, anon;
grant execute on function public.najm_transfers_incoming() to authenticated;

-- The recipient accepts (becomes the owner) or declines.
create or replace function public.najm_transfer_answer(p_id bigint, p_accept boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare t najm_transfers; me text := lower(coalesce(auth.jwt() ->> 'email', '')); old_email text;
begin
  select * into t from najm_transfers where id = p_id and status = 'pending' and expires_at > now() for update;
  if t.id is null or t.to_email <> me or me = '' then raise exception 'NOT_FOUND'; end if;
  if not p_accept then
    update najm_transfers set status = 'declined', done_at = now() where id = t.id;
    perform najm_notify(t.from_user, 'info', 'رُفض نقل المشروع', 'لم يقبل المستلم نقل ملكية المشروع، وما زال في حسابك.', '/dashboard');
    return null;
  end if;
  if not exists (select 1 from najm_projects where id = t.project_id and owner = t.from_user) then raise exception 'NOT_FOUND'; end if;
  perform set_config('najm.transfer', t.project_id::text, true);
  update najm_projects set owner = auth.uid(), updated_at = now() where id = t.project_id;
  perform set_config('najm.transfer', '', true);
  -- the old owner's team rows go; the new owner's own member row goes; the agency keeps editor access if chosen
  select lower(email) into old_email from auth.users where id = t.from_user;
  delete from najm_members where project_id = t.project_id and (team or email = me);
  update najm_members set owner = auth.uid() where project_id = t.project_id;
  -- site data now belongs to the new owner; the agency's own payment keys and app connections leave with the agency
  update najm_events set owner = auth.uid() where project_id = t.project_id;
  update najm_pay_orders set owner = auth.uid() where project_id = t.project_id;
  update najm_content set owner = auth.uid() where project_id = t.project_id;
  update najm_posts set owner = auth.uid() where project_id = t.project_id;
  update najm_reports set owner = auth.uid() where project_id = t.project_id;
  update najm_versions set owner = auth.uid() where project_id = t.project_id;
  update najm_messages set owner = auth.uid() where project_id = t.project_id and owner = t.from_user;
  delete from najm_pay_keys where project_id = t.project_id;
  delete from najm_integrations where project_id = t.project_id;
  if t.keep_access and old_email is not null then
    insert into najm_members(project_id, owner, email, role) values (t.project_id, auth.uid(), old_email, 'editor') on conflict (project_id, email) do update set role = 'editor', team = false;
  end if;
  update najm_transfers set status = 'accepted', done_at = now() where id = t.id;
  perform najm_notify(t.from_user, 'info', 'قُبل نقل المشروع', 'أصبح المشروع في حساب العميل' || case when t.keep_access then '، وما زلت عضواً محرراً فيه.' else '.' end, '/dashboard');
  return t.project_id;
end $$;
revoke all on function public.najm_transfer_answer(bigint, boolean) from public, anon;
grant execute on function public.najm_transfer_answer(bigint, boolean) to authenticated;
