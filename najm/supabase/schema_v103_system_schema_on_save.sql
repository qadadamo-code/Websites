-- v103: seed schema for an owner's system when a build completes or its checked draft is approved.
-- New tables only. No scan/backfill of existing projects or changes to stored data/schema rules on install.
-- Source declarations are untrusted HTML; accept one strict JSON block and bounded known field types.
create or replace function public.najm_declared_system_rules(p_html text)
returns table(collection text, fields jsonb) language plpgsql immutable set search_path = '' as $$
declare
  m text[]; raw jsonb; c record; f jsonb; k text; typ text; fld jsonb; opts jsonb; mn jsonb; mx jsonb;
  seen text[]; n int := 0;
begin
  m := regexp_match(coalesce(p_html, ''), '<script[^>]*?[[:space:]]id[[:space:]]*?=[[:space:]]*?["'']najm-schema["''][^>]*?>(.*?)</script[[:space:]]*?>', 'is');
  if m is null or length(m[1]) > 100000 then return; end if;
  begin
    raw := m[1]::jsonb;
  exception when others then
    -- Bad model-produced declaration, not a database error or a reason to fail a valid HTML save.
    return;
  end;
  if jsonb_typeof(raw) is distinct from 'object' then return; end if;
  for c in select key, value from jsonb_each(raw) where key ~ '^[a-z0-9_]{1,40}$' and jsonb_typeof(value) = 'array' order by key loop
    fields := '[]'::jsonb; seen := array[]::text[];
    for f in select value from jsonb_array_elements(c.value) limit 40 loop
      if jsonb_typeof(f) is distinct from 'object' or jsonb_typeof(f->'key') is distinct from 'string' then continue; end if;
      k := btrim(f->>'key');
      if k !~ '^[A-Za-z0-9_؀-ۿ]{1,40}$' or left(k,1) = '_' or k = any(seen) then continue; end if;
      typ := coalesce(f->>'type','text');
      if typ not in ('text','number','date','bool','email','phone','url','select') then typ := 'text'; end if;
      fld := jsonb_build_object('key', k, 'type', typ);
      if jsonb_typeof(f->'label') = 'string' and btrim(f->>'label') <> '' then fld := fld || jsonb_build_object('label', left(btrim(f->>'label'),60)); end if;
      if f->'required' = 'true'::jsonb then fld := fld || '{"required":true}'::jsonb; end if;
      if f->'unique' = 'true'::jsonb then fld := fld || '{"unique":true}'::jsonb; end if;
      if typ = 'select' then
        select coalesce(jsonb_agg(option order by first_at),'[]'::jsonb) into opts from (
          select btrim(v #>> '{}') as option, min(ord) as first_at
          from jsonb_array_elements(case when jsonb_typeof(f->'options') = 'array' then f->'options' else '[]'::jsonb end) with ordinality x(v,ord)
          where jsonb_typeof(v) = 'string' and length(btrim(v #>> '{}')) between 1 and 160
          group by btrim(v #>> '{}') order by min(ord) limit 40
        ) x;
        if jsonb_array_length(opts) = 0 then fld := fld || '{"type":"text"}'::jsonb;
        else fld := fld || jsonb_build_object('options', opts); end if;
      elsif typ = 'number' then
        mn := case when jsonb_typeof(f->'min') = 'number' then f->'min' end;
        mx := case when jsonb_typeof(f->'max') = 'number' then f->'max' end;
        if mn is null or mx is null or mn <= mx then
          if mn is not null then fld := fld || jsonb_build_object('min', mn); end if;
          if mx is not null then fld := fld || jsonb_build_object('max', mx); end if;
        end if;
      end if;
      seen := array_append(seen, k); fields := fields || jsonb_build_array(fld);
    end loop;
    if jsonb_array_length(fields) > 0 then
      collection := c.key; return next; n := n+1; exit when n >= 30;
    end if;
  end loop;
end $$;
revoke execute on function public.najm_declared_system_rules(text) from public, anon, authenticated;

create or replace function public.najm_seed_system_rules_on_save() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rule record;
begin
  -- Preserve the current owner-only schema policy; design editors may not silently change data rules.
  if new.kind is distinct from 'system' or new.html is null or auth.uid() is null or auth.uid() is distinct from new.owner then return new; end if;
  -- A manual HTML edit or version/site-only restore must not change data rules.
  if tg_op <> 'UPDATE' or new.html is not distinct from old.html or current_setting('najm.actor', true) = 'restore' then return new; end if;
  if not (old.building_since is not null and new.building_since is null)
     and current_setting('najm.approving_system_draft', true) is distinct from new.id::text then return new; end if;
  if position('najm-schema' in new.html) = 0 then return new; end if;
  -- Lock only this project. New rows cannot acquire its FK key-share lock until schema is installed.
  perform id from public.najm_projects where id = new.id for update;
  for rule in select * from public.najm_declared_system_rules(new.html) loop
    if not exists (select 1 from public.najm_records r where r.project_id = new.id and r.collection = rule.collection) then
      insert into public.najm_collections(project_id,name,fields,updated_at)
        values(new.id,rule.collection,rule.fields,now())
      on conflict(project_id,name) do update set fields=excluded.fields,updated_at=excluded.updated_at
        where public.najm_collections.fields = '[]'::jsonb;
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.najm_seed_system_rules_on_save() from public, anon, authenticated;
drop trigger if exists najm_seed_system_rules_on_save_t on public.najm_projects;
create trigger najm_seed_system_rules_on_save_t
  after update of html on public.najm_projects
  for each row execute function public.najm_seed_system_rules_on_save();

-- Preserve the v85 checked-draft gate exactly; mark the verified apply transaction only.
create or replace function public.najm_apply_checked_system_draft(p_project uuid, p_hash text, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_html text;
  v_hash text;
  v_check public.najm_site_checks%rowtype;
  v_result jsonb;
begin
  if auth.uid() is null or not coalesce(public.najm_owns(p_project) or public.najm_member_edits(p_project), false) then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  select p.kind into v_kind from public.najm_projects p where p.id = p_project for update;
  if not found or v_kind is distinct from 'system' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  select d.html into v_html from public.najm_drafts d where d.project_id = p_project for update;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'error', 'NO_DRAFT'); end if;
  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_html, 'UTF8')), 'hex');
  if v_hash is distinct from p_hash then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'DRAFT_CHANGED');
  end if;
  select c.* into v_check from public.najm_site_checks c
  where c.project_id = p_project and c.html_hash = v_hash and c.target = 'draft'
    and c.created_at > pg_catalog.now() - interval '3 days'
  order by c.id desc limit 1;
  if not found or v_check.server_critical > 0 or v_check.critical > 0
     or (v_check.report->>'browser') is distinct from 'true'
     or not coalesce((v_check.report->'runs') @> '[{"width":390},{"width":820},{"width":1280}]'::jsonb, false)
     or exists (
       select 1 from pg_catalog.jsonb_array_elements(
         case when pg_catalog.jsonb_typeof(v_check.report->'items') = 'array' then v_check.report->'items' else '[]'::jsonb end
       ) as item where item->>'id' in ('timeout','probe')
     ) then return pg_catalog.jsonb_build_object('ok', false, 'error', 'DRAFT_CHECK_REQUIRED');
  end if;
  -- Mark only this checked approval's HTML save so v103 can seed new rules atomically.
  perform pg_catalog.set_config('najm.approving_system_draft', p_project::text, true);
  v_result := public.najm_draft_apply(p_project, p_force);
  perform pg_catalog.set_config('najm.approving_system_draft', '', true);
  return v_result;
end;
$$;
revoke all on function public.najm_apply_checked_system_draft(uuid, text, boolean) from public, anon;
grant execute on function public.najm_apply_checked_system_draft(uuid, text, boolean) to authenticated;
