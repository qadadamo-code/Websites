-- v97: more channel kinds (YouTube comments now; TikTok and X reserved) and polling for channels that have no webhook.
-- The kind list on najm_inbox_channels only grows: every kind that was allowed stays allowed.
alter table public.najm_inbox_channels drop constraint if exists najm_inbox_channels_kind_check,
  add constraint najm_inbox_channels_kind_check check (kind in ('site', 'widget', 'telegram', 'whatsapp', 'messenger', 'instagram', 'email', 'youtube', 'tiktok', 'x'));

-- Keep small working values beside a channel's credentials (where reading stopped, a renewed token). Server only.
create or replace function public.najm_inbox_channel_patch(p_secret text, p_channel uuid, p_value jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if jsonb_typeof(p_value) <> 'object' or pg_column_size(p_value) > 8000 then return false; end if;
  update najm_inbox_channels set secret = secret || p_value where id = p_channel and active;
  return found;
end $$;
revoke all on function public.najm_inbox_channel_patch(text, uuid, jsonb) from public;
grant execute on function public.najm_inbox_channel_patch(text, uuid, jsonb) to anon, authenticated;

-- The connected channels that must be asked for news, because the service does not call us (server only).
create or replace function public.najm_inbox_poll_list(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'project', c.project_id, 'kind', c.kind, 'external_id', c.external_id, 'secret', c.secret) order by c.created_at)
    from (select * from najm_inbox_channels where active and kind = 'youtube' order by created_at limit 200) c), '[]'::jsonb);
end $$;
revoke all on function public.najm_inbox_poll_list(text) from public;
grant execute on function public.najm_inbox_poll_list(text) to anon, authenticated;

create or replace function public.najm_inbox_poll_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_inbox_channels where active and kind = 'youtube') then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/inbox', body := '{"job":"poll"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_inbox_poll_tick() from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'najm-inbox-poll') then
    perform cron.schedule('najm-inbox-poll', '*/5 * * * *', 'select public.najm_inbox_poll_tick()');
  end if;
end $$;
