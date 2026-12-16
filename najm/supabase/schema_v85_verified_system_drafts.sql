-- Bind system-draft approval to the exact HTML and a complete automated browser report.
-- The existing owner/editor permissions, draft conflict checks and version history still apply.
create or replace function public.najm_apply_checked_system_draft(p_project uuid, p_hash text, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_html text;
  v_hash text;
  v_check public.najm_site_checks%rowtype;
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
  return public.najm_draft_apply(p_project, p_force);
end;
$$;
revoke all on function public.najm_apply_checked_system_draft(uuid, text, boolean) from public, anon;
grant execute on function public.najm_apply_checked_system_draft(uuid, text, boolean) to authenticated;

