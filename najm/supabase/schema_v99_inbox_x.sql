-- v99: X (Twitter) accounts are read on the same five-minute round as YouTube channels. Additive: two functions
-- replaced with a wider list of kinds, nothing else changes.
create or replace function public.najm_inbox_poll_list(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'project', c.project_id, 'kind', c.kind, 'external_id', c.external_id, 'secret', c.secret) order by c.created_at)
    from (select * from najm_inbox_channels where active and kind in ('youtube', 'x') order by created_at limit 200) c), '[]'::jsonb);
end $$;
revoke all on function public.najm_inbox_poll_list(text) from public;
grant execute on function public.najm_inbox_poll_list(text) to anon, authenticated;

create or replace function public.najm_inbox_poll_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_inbox_channels where active and kind in ('youtube', 'x')) then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/inbox', body := '{"job":"poll"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_inbox_poll_tick() from public, anon, authenticated;
