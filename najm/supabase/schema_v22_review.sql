-- v22: private review link. The owner of a paid account shares an unpublished design through a secret link
-- (valid 14 days, can be cancelled); the reviewer may leave short notes. Additive only.
create table if not exists public.najm_review_links (
  token text primary key,
  project_id uuid not null unique references public.najm_projects(id) on delete cascade,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);
alter table public.najm_review_links enable row level security;
create policy najm_review_links_owner on public.najm_review_links for select to authenticated
  using (exists (select 1 from public.najm_projects p where p.id = project_id and p.owner = (select auth.uid())));

create table if not exists public.najm_review_notes (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  name text not null default '',
  body text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists najm_review_notes_project on public.najm_review_notes(project_id, id desc);
alter table public.najm_review_notes enable row level security;
create policy najm_review_notes_owner on public.najm_review_notes for select to authenticated
  using (exists (select 1 from public.najm_projects p where p.id = project_id and p.owner = (select auth.uid())));

-- Owner turns the link on (returns the token, renewing an expired one) or off.
create or replace function public.najm_review_link(p_project uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_plan text; v_admin boolean; v_tok text; v_exp timestamptz;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'AUTH'); end if;
  if not exists (select 1 from najm_projects where id = p_project and owner = v_uid and html is not null) then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if not p_on then
    delete from najm_review_links where project_id = p_project;
    return jsonb_build_object('ok', true, 'token', null);
  end if;
  select plan, coalesce(is_admin, false) into v_plan, v_admin from najm_profiles where id = v_uid;
  if coalesce(v_plan, 'free') = 'free' and not v_admin then return jsonb_build_object('ok', false, 'error', 'PLAN_REQUIRED'); end if;
  delete from najm_review_links where project_id = p_project and expires_at < now();
  select token, expires_at into v_tok, v_exp from najm_review_links where project_id = p_project;
  if v_tok is null then
    v_tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into najm_review_links(token, project_id, created_by) values (v_tok, p_project, v_uid) returning expires_at into v_exp;
  end if;
  return jsonb_build_object('ok', true, 'token', v_tok, 'expires_at', v_exp);
end $$;
revoke all on function public.najm_review_link(uuid, boolean) from public, anon;
grant execute on function public.najm_review_link(uuid, boolean) to authenticated;

-- Anyone holding a valid link reads the current design. Nothing else about the project is returned.
create or replace function public.najm_review_site(p_token text)
returns table(name text, html text) language sql stable security definer set search_path = public as $$
  select p.name, p.html from najm_review_links l
  join najm_projects p on p.id = l.project_id
  join najm_profiles f on f.id = p.owner
  where l.token = p_token and length(p_token) = 64 and l.expires_at > now() and p.html is not null and p.archived_at is null
    and (coalesce(f.plan, 'free') <> 'free' or coalesce(f.is_admin, false))
$$;
revoke all on function public.najm_review_site(text) from public;
grant execute on function public.najm_review_site(text) to anon, authenticated;

-- A reviewer leaves a note. Short text only, at most 40 notes per project per day.
create or replace function public.najm_review_note(p_token text, p_name text, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_project uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  select project_id into v_project from najm_review_links where token = p_token and length(p_token) = 64 and expires_at > now();
  if v_project is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if length(v_body) < 2 or length(v_body) > 1000 then return jsonb_build_object('ok', false, 'error', 'LENGTH'); end if;
  if (select count(*) from najm_review_notes where project_id = v_project and created_at > now() - interval '1 day') >= 40 then return jsonb_build_object('ok', false, 'error', 'LIMIT'); end if;
  insert into najm_review_notes(project_id, name, body) values (v_project, left(btrim(coalesce(p_name, '')), 60), v_body);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.najm_review_note(text, text, text) from public;
grant execute on function public.najm_review_note(text, text, text) to anon, authenticated;

-- Owner marks a note as handled.
create or replace function public.najm_review_note_done(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update najm_review_notes n set done = true where n.id = p_id and exists (select 1 from najm_projects p where p.id = n.project_id and p.owner = auth.uid());
  return found;
end $$;
revoke all on function public.najm_review_note_done(bigint) from public, anon;
grant execute on function public.najm_review_note_done(bigint) to authenticated;
