-- v102 (NOT applied: replaces an existing trigger function, waits for the owner's approval).
-- Also: a number field may carry "min" and "max"; a value outside them is refused (NAJM_INVALID:<field>:min|max).
-- Fields without min/max behave exactly as before.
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
    if typ = 'number' and jsonb_typeof(f->'min') = 'number' and v::numeric < (f->>'min')::numeric then raise exception 'NAJM_INVALID:%:min', k; end if;
    if typ = 'number' and jsonb_typeof(f->'max') = 'number' and v::numeric > (f->>'max')::numeric then raise exception 'NAJM_INVALID:%:max', k; end if;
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
