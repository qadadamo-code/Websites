-- v104: require v100. Cancellation stops new sends but cannot retract a send already handed to the provider.
-- Retain any in-flight pending row so the provider result can still be recorded once (or UNKNOWN on timeout).
create or replace function public.najm_inbox_campaign_cancel(p_campaign uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from najm_inbox_campaigns where id = p_campaign;
  if pid is null or auth.uid() is null or not najm_agent_can(pid) then raise exception 'FORBIDDEN'; end if;
  update najm_inbox_campaigns set status = 'canceled', finished_at = now() where id = p_campaign and status in ('scheduled', 'sending');
  if not found then return false; end if;
  update najm_inbox_sends set status = 'skipped', error = 'CANCELED'
    where campaign_id = p_campaign and status = 'pending' and tried_at is null;
  return true;
end $$;
revoke all on function public.najm_inbox_campaign_cancel(uuid) from public, anon;
grant execute on function public.najm_inbox_campaign_cancel(uuid) to authenticated;

-- The private contact and provider response window must still qualify when the scheduled send is attempted.
create or replace function public.najm_inbox_campaign_go(p_secret text, p_send bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare s record; ok boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into s from najm_inbox_sends where id = p_send and status = 'pending' and tried_at is null for update;
  if s.id is null then return false; end if;
  select c.status = 'sending' and ch.active and ch.kind in ('telegram', 'whatsapp', 'messenger', 'instagram')
      and ch.project_id = s.project_id and cv.project_id = s.project_id and cv.channel_id = ch.id
      and ct.project_id = s.project_id and ct.channel_id = ch.id and ct.external_id = s.ext
      and s.ext not like 'c:%' and not ct.no_campaigns
      and (ch.kind not in ('messenger', 'instagram') or exists (
        select 1 from najm_inbox_msgs m where m.conv_id = cv.id and m.dir = 'in' and m.created_at >= now() - interval '23 hours'
      )) into ok
    from najm_inbox_campaigns c join najm_inbox_channels ch on ch.id = c.channel_id
      join najm_inbox_convs cv on cv.id = s.conv_id join najm_inbox_contacts ct on ct.id = cv.contact_id
    where c.id = s.campaign_id;
  if not coalesce(ok, false) then
    update najm_inbox_sends set status = 'skipped', error = 'STOPPED' where id = s.id;
    update najm_inbox_campaigns x set status = 'done', finished_at = now() where x.id = s.campaign_id and x.status = 'sending' and not exists (select 1 from najm_inbox_sends z where z.campaign_id = x.id and z.status = 'pending');
    return false;
  end if;
  update najm_inbox_sends set tried_at = now() where id = s.id;
  return true;
end $$;
revoke all on function public.najm_inbox_campaign_go(text, bigint) from public, authenticated;
grant execute on function public.najm_inbox_campaign_go(text, bigint) to anon;

-- A canceled campaign's in-flight rows must still reach the v100 UNKNOWN cleanup even if no campaigns are running.
create or replace function public.najm_inbox_campaign_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare sec text;
begin
  if not exists (select 1 from najm_inbox_campaigns c where (c.status = 'scheduled' and c.scheduled_at <= now())
      or (c.status = 'sending' and exists (select 1 from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'pending' and (s.taken_at is null or s.taken_at < now() - interval '10 minutes'))))
      and not exists (select 1 from najm_inbox_sends s where s.status = 'pending' and s.tried_at < now() - interval '15 minutes') then return; end if;
  select value into sec from najm_settings where key = 'cron_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://najm.theplanetco.com/api/cron/inbox', body := '{"job":"campaigns"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-najm-secret', sec), timeout_milliseconds := 10000);
end $$;
revoke all on function public.najm_inbox_campaign_tick() from public, anon, authenticated;
