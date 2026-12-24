-- v101: a restored record keeps the number it had when the backup was taken.
-- Before this, a backup did not store record numbers, so every restore gave each record a new one and anything that
-- pointed at a record by its number (a link field, a URL, an outside system) lost it.
-- Backups made before this change hold no numbers and are restored as before (new numbers).
create or replace function public.najm_backup_make(p_project uuid, p_kind text, p_by uuid) returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; recs jsonb; cols jsonb; h text;
begin
  select html into h from najm_projects where id = p_project;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'collection', collection, 'data', data, 'scope', scope, 'created_at', created_at) order by id), '[]'::jsonb) into recs from (select * from najm_records where project_id = p_project order by id limit 20000) x;
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'label', label, 'fields', fields)), '[]'::jsonb) into cols from najm_collections where project_id = p_project;
  insert into najm_backups(project_id, kind, html, records, collections, rows, bytes, created_by)
  values (p_project, p_kind, h, recs, cols, jsonb_array_length(recs), coalesce(length(h), 0) + pg_column_size(recs), p_by) returning id into v_id;
  delete from najm_backups where project_id = p_project and id in (select id from najm_backups where project_id = p_project order by id desc offset 14);
  return v_id;
end $$;
revoke execute on function public.najm_backup_make(uuid, text, uuid) from public, anon, authenticated;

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
    -- the saved number is used again unless it is missing or (never expected) held by another project's record
    insert into najm_records(id, project_id, collection, data, scope, created_at)
      select coalesce(case when (x->>'id') ~ '^[0-9]{1,18}$' and not exists (select 1 from najm_records r where r.id = (x->>'id')::bigint) then (x->>'id')::bigint end, nextval('najm_records_id_seq')),
        b.project_id, x->>'collection', x->'data', x->>'scope', coalesce((x->>'created_at')::timestamptz, now()) from jsonb_array_elements(b.records) x;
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

-- A link to another table is checked when the record is added or when THAT link changes. Before this, a link that had
-- lost its target (for example after an old restore) blocked every edit of the record, even of unrelated fields.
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
    if typ = 'ref' and coalesce(f->>'ref', '') <> '' and (tg_op = 'INSERT' or (new.data->>k) is distinct from (old.data->>k))
       and not exists (select 1 from najm_records r where r.project_id = new.project_id and r.collection = f->>'ref' and r.id::text = v) then raise exception 'NAJM_INVALID:%:ref', k; end if;
    if coalesce((f->>'unique')::boolean, false) and exists (select 1 from najm_records r where r.project_id = new.project_id and r.collection = new.collection and r.id is distinct from new.id and lower(btrim(r.data->>k)) = lower(v)) then
      raise exception 'NAJM_INVALID:%:unique', k;
    end if;
  end loop;
  return new;
end $$;

-- Links whose target record no longer exists, per table and field, so the owner can see and repair them.
create or replace function public.najm_data_orphans(p_project uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('collection', x.collection, 'field', x.k, 'ref', x.ref, 'count', x.c) order by x.collection, x.k) from (
    select c.name as collection, f->>'key' as k, f->>'ref' as ref, count(*) as c
    from najm_collections c cross join lateral jsonb_array_elements(case when jsonb_typeof(c.fields) = 'array' then c.fields else '[]'::jsonb end) f
    join najm_records r on r.project_id = c.project_id and r.collection = c.name
    where c.project_id = p_project and f->>'type' = 'ref' and coalesce(f->>'ref', '') <> '' and nullif(btrim(coalesce(r.data->>(f->>'key'), '')), '') is not null
      and not exists (select 1 from najm_records t where t.project_id = c.project_id and t.collection = f->>'ref' and t.id::text = btrim(r.data->>(f->>'key')))
    group by c.name, f->>'key', f->>'ref') x), '[]'::jsonb);
end $$;
revoke all on function public.najm_data_orphans(uuid) from public, anon;
grant execute on function public.najm_data_orphans(uuid) to authenticated;
