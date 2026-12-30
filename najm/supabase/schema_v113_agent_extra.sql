-- v113 (30 Dec 2026): what the finance and team roles read in a scheduled run, beyond site events: expenses by
-- category, returns, and the project's team members. New function only; nothing existing is changed.
-- Secret-gated (server only), same as najm_agent_context.
create or replace function public.najm_agent_extra(p_secret text, p_agent bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a najm_agents; days int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into a from najm_agents where id = p_agent;
  if a.id is null then return null; end if;
  days := case a.cadence when 'daily' then 1 else 7 end;
  return jsonb_build_object(
    'days', days,
    'expenses', coalesce((select jsonb_agg(jsonb_build_object('category', category, 'total', total, 'n', n))
      from (select category, sum(amount) total, count(*) n from najm_store_expenses
            where project_id = a.project_id and spent_on >= current_date - days group by category order by sum(amount) desc limit 40) e), '[]'::jsonb),
    'returns', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'amount', amount, 'at', created_at::date))
      from (select status, amount, created_at from najm_returns
            where project_id = a.project_id and created_at > now() - make_interval(days => days) order by id desc limit 100) r), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('email', email, 'role', role, 'perms', perms, 'since', created_at::date))
      from (select email, role, perms, created_at from najm_members where project_id = a.project_id order by id limit 50) m), '[]'::jsonb));
end $$;
revoke all on function public.najm_agent_extra(text, bigint) from public;
grant execute on function public.najm_agent_extra(text, bigint) to anon, authenticated;
