-- v86 (18 Dec 2026): build log for the project's owner (backlog 94).
-- Reads the rows the build route already writes (najm_build_runs, v81) for one project: when, build or edit, how it
-- ended, how long it took and the stars charged. The model is returned only to Najm's admins, because customers are
-- not shown model names. Nothing of the request or the page is stored or returned. Read-only.

create or replace function public.najm_project_build_log(p_project uuid, p_limit int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare adm boolean := najm_is_admin();
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_member_edits(p_project) or adm) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'runs', coalesce((select jsonb_agg(jsonb_build_object('at', r.created_at, 'kind', r.kind, 'outcome', r.outcome, 'ms', r.ms, 'stars', r.stars,
        'model', case when adm then r.model else null end) order by r.created_at desc)
      from (select * from najm_build_runs where project_id = p_project order by created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100)) r), '[]'::jsonb),
    'days30', (select jsonb_build_object('total', count(*), 'ok', count(*) filter (where outcome = 'ok'), 'stars', coalesce(sum(stars), 0), 'avg_ms', coalesce(round(avg(ms) filter (where outcome = 'ok')), 0))
      from najm_build_runs where project_id = p_project and created_at > now() - interval '30 days'));
end $$;
revoke all on function public.najm_project_build_log(uuid, int) from public;
grant execute on function public.najm_project_build_log(uuid, int) to authenticated;
