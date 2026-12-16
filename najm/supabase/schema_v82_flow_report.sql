-- v82 (15 Dec 2026): the "report" step in automations (backlog 132).
-- A flow step can send the owner a summary of the site's last day or week. The server reads, for one project, how
-- many visits there were and the other events (orders, bookings, reviews, messages) with only what the summary needs:
-- the type, the total and a review's rating. Nothing is written. Called by the app's server with the cron secret.

create or replace function public.najm_flow_report_events(p_secret text, p_project uuid, p_hours int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(hours => least(greatest(coalesce(p_hours, 24), 1), 744));
begin
  if najm_secret_ok(p_secret) is distinct from true then raise exception 'unauthorized'; end if;
  return jsonb_build_object(
    'visits', (select count(*) from najm_events where project_id = p_project and type = 'visit' and created_at > since),
    'events', coalesce((select jsonb_agg(jsonb_build_object('type', e.type, 'total', e.total,
        'data', case when e.type = 'review' then jsonb_build_object('rating', e.data -> 'rating') else '{}'::jsonb end))
      from (select type, total, data from najm_events where project_id = p_project and type <> 'visit' and created_at > since
            order by created_at desc limit 5000) e), '[]'::jsonb));
end $$;
revoke all on function public.najm_flow_report_events(text, uuid, int) from public;
grant execute on function public.najm_flow_report_events(text, uuid, int) to anon, authenticated;
