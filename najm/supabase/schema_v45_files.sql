-- v45 (11 Dec 2026): multi-file projects. Besides the home page (najm_projects.html), a project can hold more pages
-- (about.html), style sheets, scripts, JSON, SVG and text files, edited in Najm's code editor and served under
-- /s/<slug>/<path> once the site is published. Every save keeps the earlier copy (last 20 per file). GitHub joins the
-- owner's connections so a project can be pushed to, or pulled from, the owner's own repository.

create table if not exists public.najm_files (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  path text not null check (path ~ '^[a-z0-9][a-z0-9_-]{0,60}(/[a-z0-9][a-z0-9_-]{0,60}){0,3}\.(html|css|js|json|txt|svg|xml|md)$' and path <> 'index.html'),
  content text not null default '' check (length(content) <= 400000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (project_id, path)
);
alter table public.najm_files enable row level security;
drop policy if exists najm_files_rw on public.najm_files;
create policy najm_files_rw on public.najm_files for all using (najm_agent_can(project_id) or najm_is_admin()) with check (najm_agent_can(project_id) or najm_is_admin());

create table if not exists public.najm_file_history (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  path text not null,
  content text not null,
  saved_at timestamptz not null default now(),
  saved_by uuid
);
create index if not exists najm_file_history_path on public.najm_file_history(project_id, path, id desc);
alter table public.najm_file_history enable row level security;
drop policy if exists najm_file_history_read on public.najm_file_history;
create policy najm_file_history_read on public.najm_file_history for select using (najm_agent_can(project_id) or najm_is_admin());

-- Limits (60 files, 3 MB a project) and the earlier copy on every change or removal.
create or replace function public.najm_files_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; total bigint;
begin
  if tg_op = 'INSERT' then
    -- an upsert of an existing file is checked by the update branch
    if exists (select 1 from najm_files where project_id = new.project_id and path = new.path) then return new; end if;
    select count(*), coalesce(sum(length(content)), 0) into n, total from najm_files where project_id = new.project_id;
    if n >= 60 then raise exception 'FILES_LIMIT'; end if;
    if total + length(new.content) > 3000000 then raise exception 'FILES_SIZE'; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.content is distinct from old.content then
      select coalesce(sum(length(content)), 0) into total from najm_files where project_id = new.project_id and path <> old.path;
      if total + length(new.content) > 3000000 then raise exception 'FILES_SIZE'; end if;
      insert into najm_file_history(project_id, path, content, saved_by) values (old.project_id, old.path, old.content, auth.uid());
      delete from najm_file_history where id in (select id from najm_file_history where project_id = old.project_id and path = old.path order by id desc offset 20);
    end if;
    new.updated_at := now(); new.updated_by := auth.uid();
    return new;
  end if;
  -- a removed file keeps one copy, unless the whole project is going away
  if exists (select 1 from najm_projects where id = old.project_id) then
    insert into najm_file_history(project_id, path, content, saved_by) values (old.project_id, old.path, old.content, auth.uid());
  end if;
  return old;
end $$;
drop trigger if exists najm_files_guard_ins on public.najm_files;
create trigger najm_files_guard_ins before insert on public.najm_files for each row execute function public.najm_files_guard();
drop trigger if exists najm_files_guard_upd on public.najm_files;
create trigger najm_files_guard_upd before update on public.najm_files for each row execute function public.najm_files_guard();
drop trigger if exists najm_files_guard_del on public.najm_files;
create trigger najm_files_guard_del before delete on public.najm_files for each row execute function public.najm_files_guard();

-- Public: one file of a published site, and the list of its page paths (for links and the sitemap).
create or replace function public.najm_public_file(p_slug text, p_path text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('content', f.content, 'updated_at', f.updated_at)
  from najm_projects p join najm_files f on f.project_id = p.id
  where p.slug = lower(p_slug) and p.published and p.archived_at is null and f.path = lower(p_path)
$$;
grant execute on function public.najm_public_file(text, text) to anon, authenticated;

create or replace function public.najm_public_paths(p_slug text) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(f.path order by f.path), '{}') from najm_projects p join najm_files f on f.project_id = p.id
  where p.slug = lower(p_slug) and p.published and p.archived_at is null
$$;
grant execute on function public.najm_public_paths(text) to anon, authenticated;

-- GitHub (a fine-grained token limited to one repository) joins the owner's connections.
alter table public.najm_connections drop constraint if exists najm_connections_kind_check;
alter table public.najm_connections add constraint najm_connections_kind_check check (kind in ('telegram', 'slack', 'stripe', 'github'));
