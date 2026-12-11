-- v32: project data as real tables (11 Dec 2026).
-- 1) najm_collections: an optional schema per collection (fields, types, required, unique, select options,
--    references to other collections). When a schema exists, every insert/update of najm_records in that
--    collection is validated in the database, whoever writes it (the site through najm_db, the owner's data editor).
-- 2) najm_db_log: an activity log of every record change (who, what, when), kept to the last 5000 per project.
-- 3) najm_backups: snapshots of a project's page and data, made by hand or nightly, restorable by the owner.
-- Additive only: projects without a schema behave exactly as before.

create table if not exists public.najm_collections (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  name text not null check (name ~ '^[a-z0-9_]{1,40}$'),
  label text,
  fields jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (project_id, name)
);
alter table public.najm_collections enable row level security;
drop policy if exists najm_collections_sel on public.najm_collections;
create policy najm_collections_sel on public.najm_collections for select using (najm_owns(project_id) or najm_member_of(project_id) or najm_is_admin());
drop policy if exists najm_collections_write on public.najm_collections;
create policy najm_collections_write on public.najm_collections for all using (najm_owns(project_id) or najm_member_edits(project_id)) with check (najm_owns(project_id) or najm_member_edits(project_id));

-- Validation against the collection schema. Errors read NAJM_INVALID:<field>:<reason>.
create or replace function public.najm_records_validate() returns trigger language plpgsql security definer set search_path = public as $$
declare f jsonb; k text; v text; typ text; flds jsonb;
begin
  if current_setting('najm.restoring', true) = '1' then return new; end if;
  select fields into flds from najm_collections where project_id = new.project_id and name = new.collection;
  if flds is null or jsonb_typeof(flds) <> 'array' or jsonb_array_length(flds) = 0 then return new; end if;
  for f in select * from jsonb_array_elements(flds) loop
    k := f->>'key'; typ := coalesce(f->>'type', 'text');
    if k is null or k = '' then continue; end if;
    v := nullif(btrim(coalesce(new.data->>k, '')), '');
    if v is null then
      if coalesce((f->>'required')::boolean, false) then raise exception 'NAJM_INVALID:%:required', k; end if;
      continue;
    end if;
    if typ = 'number' and v !~ '^-?[0-9]+(\.[0-9]+)?$' then raise exception 'NAJM_INVALID:%:number', k; end if;
    if typ = 'date' and v !~ '^\d{4}-\d{2}-\d{2}' then raise exception 'NAJM_INVALID:%:date', k; end if;
    if typ = 'bool' and lower(v) not in ('true', 'false', '1', '0', 'yes', 'no', 'نعم', 'لا') then raise exception 'NAJM_INVALID:%:bool', k; end if;
    if typ = 'email' and v !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'NAJM_INVALID:%:email', k; end if;
    if typ = 'phone' and regexp_replace(v, '[^0-9]', '', 'g') !~ '^[0-9]{7,15}$' then raise exception 'NAJM_INVALID:%:phone', k; end if;
    if typ = 'url' and v !~* '^https?://' then raise exception 'NAJM_INVALID:%:url', k; end if;
    if typ = 'select' and jsonb_typeof(f->'options') = 'array' and jsonb_array_length(f->'options') > 0 and not (f->'options' ? v) then raise exception 'NAJM_INVALID:%:option', k; end if;
    if typ = 'ref' and coalesce(f->>'ref', '') <> '' and not exists (select 1 from najm_records r where r.project_id = new.project_id and r.collection = f->>'ref' and r.id::text = v) then raise exception 'NAJM_INVALID:%:ref', k; end if;
    if coalesce((f->>'unique')::boolean, false) and exists (select 1 from najm_records r where r.project_id = new.project_id and r.collection = new.collection and r.id is distinct from new.id and lower(btrim(r.data->>k)) = lower(v)) then
      raise exception 'NAJM_INVALID:%:unique', k;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists najm_records_validate_t on public.najm_records;
create trigger najm_records_validate_t before insert or update of data on public.najm_records for each row execute function najm_records_validate();

-- Activity log
create table if not exists public.najm_db_log (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  actor text not null,
  op text not null,
  collection text not null,
  record_id bigint,
  summary text,
  at timestamptz not null default now()
);
create index if not exists najm_db_log_p on public.najm_db_log(project_id, id desc);
alter table public.najm_db_log enable row level security;
drop policy if exists najm_db_log_sel on public.najm_db_log;
create policy najm_db_log_sel on public.najm_db_log for select using (najm_owns(project_id) or najm_is_admin());
revoke insert, update, delete on public.najm_db_log from anon, authenticated;

create or replace function public.najm_records_log() returns trigger language plpgsql security definer set search_path = public as $$
declare who text; r najm_records; s text;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  who := coalesce(nullif(current_setting('najm.actor', true), ''), case when auth.uid() is not null then 'user:' || auth.uid()::text else 'system' end);
  s := left(coalesce((select string_agg(key || '=' || left(value, 40), ', ') from (select key, value from jsonb_each_text(r.data) limit 4) x), ''), 200);
  insert into najm_db_log(project_id, actor, op, collection, record_id, summary) values (r.project_id, left(who, 80), lower(tg_op), r.collection, r.id, s);
  if random() < 0.02 then
    delete from najm_db_log where project_id = r.project_id and id < (select id from najm_db_log where project_id = r.project_id order by id desc offset 5000 limit 1);
  end if;
  return null;
end $$;
drop trigger if exists najm_records_log_t on public.najm_records;
create trigger najm_records_log_t after insert or update or delete on public.najm_records for each row execute function najm_records_log();

-- Collections with counts, for the data editor
create or replace function public.najm_collections_stats(p_project uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when najm_owns(p_project) or najm_is_admin() then coalesce((select jsonb_agg(jsonb_build_object('name', c, 'count', n, 'updated', u) order by c) from
    (select collection c, count(*) n, max(coalesce(updated_at, created_at)) u from najm_records where project_id = p_project group by collection
     union select name, 0, updated_at from najm_collections where project_id = p_project and not exists (select 1 from najm_records r where r.project_id = p_project and r.collection = najm_collections.name)) x), '[]'::jsonb) else '[]'::jsonb end
$$;
grant execute on function public.najm_collections_stats(uuid) to authenticated;

-- Backups
create table if not exists public.najm_backups (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  kind text not null default 'manual' check (kind in ('manual', 'auto', 'before_restore')),
  html text,
  records jsonb not null default '[]'::jsonb,
  collections jsonb not null default '[]'::jsonb,
  rows int not null default 0,
  bytes int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists najm_backups_p on public.najm_backups(project_id, id desc);
alter table public.najm_backups enable row level security;
drop policy if exists najm_backups_sel on public.najm_backups;
create policy najm_backups_sel on public.najm_backups for select using (najm_owns(project_id) or najm_is_admin());
revoke insert, update, delete on public.najm_backups from anon, authenticated;

create or replace function public.najm_backup_make(p_project uuid, p_kind text, p_by uuid) returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; recs jsonb; cols jsonb; h text;
begin
  select html into h from najm_projects where id = p_project;
  select coalesce(jsonb_agg(jsonb_build_object('collection', collection, 'data', data, 'scope', scope, 'created_at', created_at) order by id), '[]'::jsonb) into recs from (select * from najm_records where project_id = p_project order by id limit 20000) x;
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'label', label, 'fields', fields)), '[]'::jsonb) into cols from najm_collections where project_id = p_project;
  insert into najm_backups(project_id, kind, html, records, collections, rows, bytes, created_by)
  values (p_project, p_kind, h, recs, cols, jsonb_array_length(recs), coalesce(length(h), 0) + pg_column_size(recs), p_by) returning id into v_id;
  -- keep the newest 14 per project
  delete from najm_backups where project_id = p_project and id in (select id from najm_backups where project_id = p_project order by id desc offset 14);
  return v_id;
end $$;
revoke execute on function public.najm_backup_make(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.najm_backup_now(p_project uuid) returns bigint language plpgsql security definer set search_path = public as $$
begin
  if not (najm_owns(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  if (select count(*) from najm_backups where project_id = p_project and kind = 'manual' and created_at > now() - interval '1 hour') >= 5 then raise exception 'too_many'; end if;
  return najm_backup_make(p_project, 'manual', auth.uid());
end $$;
grant execute on function public.najm_backup_now(uuid) to authenticated;

-- Restore: 'data' replaces the project's records and schemas, 'site' replaces the page (and keeps a version), 'all' both.
-- A snapshot of the current state is taken first, so a restore can itself be undone.
create or replace function public.najm_backup_restore(p_backup bigint, p_what text) returns jsonb language plpgsql security definer set search_path = public as $$
declare b najm_backups; n int := 0;
begin
  select * into b from najm_backups where id = p_backup;
  if b.id is null or not (najm_owns(b.project_id) or najm_is_admin()) then raise exception 'forbidden'; end if;
  if p_what not in ('data', 'site', 'all') then raise exception 'bad_what'; end if;
  perform najm_backup_make(b.project_id, 'before_restore', auth.uid());
  perform set_config('najm.actor', 'restore', true);
  if p_what in ('data', 'all') then
    delete from najm_collections where project_id = b.project_id;
    perform set_config('najm.restoring', '1', true);
    delete from najm_records where project_id = b.project_id;
    insert into najm_records(project_id, collection, data, scope, created_at)
      select b.project_id, x->>'collection', x->'data', x->>'scope', coalesce((x->>'created_at')::timestamptz, now()) from jsonb_array_elements(b.records) x;
    get diagnostics n = row_count;
    perform set_config('najm.restoring', '', true);
    insert into najm_collections(project_id, name, label, fields) select b.project_id, x->>'name', x->>'label', coalesce(x->'fields', '[]'::jsonb) from jsonb_array_elements(b.collections) x on conflict do nothing;
  end if;
  if p_what in ('site', 'all') and b.html is not null then
    update najm_projects set html = b.html, updated_at = now() where id = b.project_id;
    insert into najm_versions(project_id, owner, html, label, kind) values (b.project_id, coalesce(auth.uid(), (select owner from najm_projects where id = b.project_id)), b.html, 'استعادة نسخة احتياطية', 'restore');
  end if;
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
grant execute on function public.najm_backup_restore(bigint, text) to authenticated;

-- Nightly: snapshot projects whose page or data changed in the last day.
create or replace function public.najm_cron_backup(p_secret text) returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  for r in select p.id from najm_projects p where p.archived_at is null and (p.updated_at > now() - interval '26 hours'
      or exists (select 1 from najm_records x where x.project_id = p.id and coalesce(x.updated_at, x.created_at) > now() - interval '26 hours')) limit 500 loop
    perform najm_backup_make(r.id, 'auto', null); n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.najm_cron_backup(text) from public, anon, authenticated;
grant execute on function public.najm_cron_backup(text) to anon, authenticated;

-- najm_db names who wrote (site admin or site member) for the activity log. Patched from the live definition so
-- nothing else in it changes.
do $$
declare d text; t text := 'if p_op in (''check'',''whoami'') then';
begin
  select pg_get_functiondef('public.najm_db(text,text,text,text,bigint,jsonb)'::regprocedure) into d;
  if position('najm.actor' in d) > 0 then return; end if;
  if position(t in d) = 0 then raise exception 'najm_db shape changed'; end if;
  d := replace(d, t, 'perform set_config(''najm.actor'', case when adm then ''site:admin'' else ''site:member:'' || mem.id end, true);' || chr(10) || '  ' || t);
  execute d;
end $$;
