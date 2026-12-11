-- v48 (11 Dec 2026): the visual data map and a check of what a field change would do before it is saved.
-- 1) najm_collections.pos: where each table sits on the map ({x, y}), shared by everyone who edits the project.
-- 2) najm_collection_check(project, table, fields): for a proposed list of fields, how many existing rows would
--    break each rule (required, type, choices, links, no duplicates). Read only; nothing is changed.
-- Additive only.

alter table public.najm_collections add column if not exists pos jsonb;

create or replace function public.najm_collection_check(p_project uuid, p_name text, p_fields jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f jsonb; k text; typ text; n int; total int; out jsonb := '[]'::jsonb; opts jsonb; refc text;
begin
  if not (najm_owns(p_project) or najm_member_edits(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) > 60 then raise exception 'bad_fields'; end if;
  select count(*) into total from najm_records where project_id = p_project and collection = p_name;
  for f in select value from jsonb_array_elements(p_fields) loop
    k := f->>'key'; typ := coalesce(f->>'type', 'text');
    if k is null or k = '' then continue; end if;
    if coalesce((f->>'required')::boolean, false) then
      select count(*) into n from najm_records where project_id = p_project and collection = p_name and nullif(btrim(coalesce(data->>k, '')), '') is null;
      if n > 0 then out := out || jsonb_build_object('key', k, 'reason', 'required', 'count', n); end if;
    end if;
    if typ in ('number', 'date', 'bool', 'email', 'phone', 'url') then
      select count(*) into n from najm_records r, lateral (select nullif(btrim(coalesce(r.data->>k, '')), '') v) x
      where r.project_id = p_project and r.collection = p_name and x.v is not null and (
        (typ = 'number' and x.v !~ '^-?[0-9]+(\.[0-9]+)?$') or
        (typ = 'date' and x.v !~ '^\d{4}-\d{2}-\d{2}') or
        (typ = 'bool' and lower(x.v) not in ('true', 'false', '1', '0', 'yes', 'no', 'نعم', 'لا')) or
        (typ = 'email' and x.v !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') or
        (typ = 'phone' and regexp_replace(x.v, '[^0-9]', '', 'g') !~ '^[0-9]{7,15}$') or
        (typ = 'url' and x.v !~* '^https?://'));
      if n > 0 then out := out || jsonb_build_object('key', k, 'reason', typ, 'count', n); end if;
    end if;
    opts := f->'options';
    if typ = 'select' and jsonb_typeof(opts) = 'array' and jsonb_array_length(opts) > 0 then
      select count(*) into n from najm_records r where r.project_id = p_project and r.collection = p_name
        and nullif(btrim(coalesce(r.data->>k, '')), '') is not null and not (opts ? btrim(r.data->>k));
      if n > 0 then out := out || jsonb_build_object('key', k, 'reason', 'option', 'count', n); end if;
    end if;
    refc := coalesce(f->>'ref', '');
    if typ = 'ref' and refc <> '' then
      select count(*) into n from najm_records r where r.project_id = p_project and r.collection = p_name
        and nullif(btrim(coalesce(r.data->>k, '')), '') is not null
        and not exists (select 1 from najm_records t where t.project_id = p_project and t.collection = refc and t.id::text = btrim(r.data->>k));
      if n > 0 then out := out || jsonb_build_object('key', k, 'reason', 'ref', 'count', n); end if;
    end if;
    if coalesce((f->>'unique')::boolean, false) then
      select coalesce(sum(c), 0) into n from (
        select count(*) c from najm_records where project_id = p_project and collection = p_name and nullif(btrim(coalesce(data->>k, '')), '') is not null
        group by lower(btrim(data->>k)) having count(*) > 1) d;
      if n > 0 then out := out || jsonb_build_object('key', k, 'reason', 'unique', 'count', n); end if;
    end if;
  end loop;
  return jsonb_build_object('total', total, 'problems', out);
end $$;
revoke execute on function public.najm_collection_check(uuid, text, jsonb) from public, anon;
grant execute on function public.najm_collection_check(uuid, text, jsonb) to authenticated;
