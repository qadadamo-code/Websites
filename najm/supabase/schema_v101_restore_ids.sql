-- v101: a restored record keeps the number it had when the backup was taken.
-- Before this, a backup did not store record numbers, so every restore gave each record a new one and anything that
-- pointed at a record by its number (a link field, a URL, an outside system) lost it.
-- Legacy snapshots without numbers can still restore collections with no declared links.
-- Reject incomplete snapshots/undo snapshots and ID conflicts before deleting any rows.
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
declare b najm_backups; n int := 0; saved_ids int := 0;
begin
  select * into b from najm_backups where id = p_backup;
  if auth.uid() is null or b.id is null or (najm_owns(b.project_id) or najm_is_admin()) is not true then raise exception 'forbidden'; end if;
  if p_what is null or p_what not in ('data', 'site', 'all') then raise exception 'bad_what'; end if;
  -- Lock this project (not all tenants) before taking the undo snapshot. FK checks acquire a conflicting
  -- key-share lock for new records/collections. Lock existing rows too to avoid overwriting a concurrent edit
  -- that wasn't captured in the undo snapshot.
  perform id from najm_projects where id = b.project_id for update;
  if not found or (najm_owns(b.project_id) or najm_is_admin()) is not true then raise exception 'forbidden'; end if;
  if p_what in ('data', 'all') then
    if jsonb_typeof(b.records) is distinct from 'array' or jsonb_typeof(b.collections) is distinct from 'array' then raise exception 'NAJM_RESTORE_INVALID_SNAPSHOT'; end if;
    -- Backups historically stopped at 20,000 rows without recording whether that was the entire data set.
    -- A snapshot at the cap is ambiguous; never delete other data to restore a potentially partial snapshot.
    if b.rows <> jsonb_array_length(b.records) or b.rows >= 20000 then raise exception 'NAJM_RESTORE_INCOMPLETE_SNAPSHOT'; end if;
    if (select count(*) from (select 1 from najm_records where project_id = b.project_id limit 20000) x) >= 20000 then raise exception 'NAJM_RESTORE_UNSAFE_UNDO'; end if;
    perform id from najm_records where project_id = b.project_id for update;
    perform name from najm_collections where project_id = b.project_id for update;
    select count(*) filter (where x ? 'id') into saved_ids from jsonb_array_elements(b.records) x;
    if saved_ids = 0 then
      -- Older snapshots cannot recover the IDs that these declared links refer to.
      if jsonb_array_length(b.records) > 0 and exists (
        select 1 from jsonb_array_elements(b.collections) c
        cross join lateral jsonb_array_elements(case when jsonb_typeof(c->'fields') = 'array' then c->'fields' else '[]'::jsonb end) f
        where f->>'type' = 'ref' and coalesce(f->>'ref', '') <> ''
      ) then raise exception 'NAJM_RESTORE_LEGACY_LINKS'; end if;
    else
      if saved_ids <> jsonb_array_length(b.records) or exists (
        select 1 from jsonb_array_elements(b.records) x
        where not (case when (x->>'id') ~ '^[0-9]{1,19}$' then (x->>'id')::numeric between 1 and 9223372036854775807 else false end)
      ) then raise exception 'NAJM_RESTORE_INVALID_SNAPSHOT'; end if;
      if exists (select 1 from jsonb_array_elements(b.records) x group by (x->>'id')::bigint having count(*) > 1) then raise exception 'NAJM_RESTORE_INVALID_SNAPSHOT'; end if;
      -- No fallback ID: a collision with another project's record means this snapshot cannot be restored
      -- with its original links. A collision after this check still aborts at the PK atomically.
      if exists (select 1 from jsonb_array_elements(b.records) x join najm_records r on r.id = (x->>'id')::bigint where r.project_id <> b.project_id) then
        raise exception 'NAJM_RESTORE_ID_CONFLICT';
      end if;
    end if;
  end if;
  perform najm_backup_make(b.project_id, 'before_restore', auth.uid());
  perform set_config('najm.actor', 'restore', true);
  if p_what in ('data', 'all') then
    delete from najm_collections where project_id = b.project_id;
    perform set_config('najm.restoring', '1', true);
    delete from najm_records where project_id = b.project_id;
    -- Saved IDs are preserved exactly; only a complete legacy (unlinked) snapshot receives new IDs.
    insert into najm_records(id, project_id, collection, data, scope, created_at)
      select case when saved_ids = 0 then nextval('najm_records_id_seq') else (x->>'id')::bigint end,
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
revoke execute on function public.najm_backup_restore(bigint, text) from public, anon;
grant execute on function public.najm_backup_restore(bigint, text) to authenticated;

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
