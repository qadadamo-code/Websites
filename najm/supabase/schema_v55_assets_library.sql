-- NAJM v55: one library per account for images, logos, files and saved page sections, reusable in every project.
-- Rows point to files already uploaded to najm-uploads (or any https address the owner adds); a saved section keeps its HTML.
-- Removing a row never deletes the file, because live sites may still show it.

create table if not exists public.najm_assets (
  id bigint generated always as identity primary key,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('image', 'logo', 'file', 'block')),
  name text not null check (char_length(name) between 1 and 120),
  url text check (url is null or (url ~ '^https://' and char_length(url) <= 1000)),
  path text check (path is null or char_length(path) <= 400),
  mime text check (mime is null or char_length(mime) <= 120),
  size bigint check (size is null or size >= 0),
  html text check (html is null or octet_length(html) <= 80000),
  project_id uuid references public.najm_projects(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint najm_assets_shape check ((kind = 'block') = (html is not null) and (kind = 'block' or url is not null))
);
create index if not exists najm_assets_owner_idx on public.najm_assets (owner, created_at desc);
create unique index if not exists najm_assets_owner_url_uq on public.najm_assets (owner, url) where url is not null;

alter table public.najm_assets enable row level security;
revoke all on public.najm_assets from anon, authenticated;
grant select, insert, delete on public.najm_assets to authenticated;
grant update (name, kind) on public.najm_assets to authenticated;

drop policy if exists najm_assets_sel on public.najm_assets;
create policy najm_assets_sel on public.najm_assets for select to authenticated using (owner = auth.uid());
drop policy if exists najm_assets_ins on public.najm_assets;
create policy najm_assets_ins on public.najm_assets for insert to authenticated with check (
  owner = auth.uid()
  -- an uploaded file must sit in the owner's own folder
  and (path is null or path like auth.uid()::text || '/%')
  -- a project link only to a project the owner owns or edits
  and (project_id is null or exists (select 1 from public.najm_projects p where p.id = project_id and p.owner = auth.uid()) or public.najm_member_edits(project_id))
);
drop policy if exists najm_assets_upd on public.najm_assets;
create policy najm_assets_upd on public.najm_assets for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists najm_assets_del on public.najm_assets;
create policy najm_assets_del on public.najm_assets for delete to authenticated using (owner = auth.uid());

-- at most 1000 items per account, and a saved section can never become a file or the other way round
create or replace function public.najm_assets_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('najm_assets:' || new.owner::text));
    if (select count(*) from public.najm_assets where owner = new.owner) >= 1000 then raise exception 'LIBRARY_FULL'; end if;
  elsif tg_op = 'UPDATE' then
    if (old.kind = 'block') <> (new.kind = 'block') then raise exception 'BAD_KIND'; end if;
  end if;
  return new;
end $$;
revoke all on function public.najm_assets_guard() from public, anon, authenticated;
drop trigger if exists najm_assets_guard on public.najm_assets;
create trigger najm_assets_guard before insert or update on public.najm_assets for each row execute function public.najm_assets_guard();
