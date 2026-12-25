-- v100: conversations service, campaign safety. No table data is changed and nothing is removed.
-- 1) A customer who opted out after the campaign was prepared, or a campaign canceled while a batch is in the
--    server's hands, is checked again at the very moment before each message leaves (najm_inbox_campaign_go).
-- 2) A message is handed to the platform at most once. tried_at is set when it leaves our hands. If the server stops
--    before the result is written, the message is never sent again: after 15 minutes it is closed as failed with
--    the reason UNKNOWN, because the platform may have delivered it.

alter table public.najm_inbox_sends add column if not exists tried_at timestamptz;

create or replace function public.najm_inbox_campaign_take(p_secret text, p_limit integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_inbox_campaigns set status = 'sending', started_at = coalesce(started_at, now()) where status = 'scheduled' and scheduled_at <= now();
  -- a send whose result never came back is closed, not repeated
  update najm_inbox_sends set status = 'failed', error = 'UNKNOWN' where status = 'pending' and tried_at < now() - interval '15 minutes';
  -- customers who opted out since the audience was fixed, and channels switched off, are left out
  update najm_inbox_sends s set status = 'skipped', error = 'OPTED_OUT'
    from najm_inbox_campaigns c, najm_inbox_convs cv, najm_inbox_contacts ct
    where s.status = 'pending' and s.tried_at is null and c.id = s.campaign_id and c.status = 'sending' and cv.id = s.conv_id and ct.id = cv.contact_id and ct.no_campaigns;
  with due as (
    select s.id from najm_inbox_sends s join najm_inbox_campaigns c on c.id = s.campaign_id
    where c.status = 'sending' and s.status = 'pending' and s.tried_at is null and (s.taken_at is null or s.taken_at < now() - interval '10 minutes')
    order by s.id limit least(greatest(coalesce(p_limit, 50), 1), 200) for update of s skip locked
  ), upd as (update najm_inbox_sends s set taken_at = now() from due where s.id = due.id returning s.*)
  select coalesce(jsonb_agg(jsonb_build_object('send', u.id, 'campaign', u.campaign_id, 'channel', c.channel_id, 'conv', u.conv_id, 'ext', u.ext, 'body', c.body, 'template', c.template)), '[]'::jsonb)
    into res from upd u join najm_inbox_campaigns c on c.id = u.campaign_id;
  update najm_inbox_campaigns c set status = 'done', finished_at = now() where c.status = 'sending' and not exists (select 1 from najm_inbox_sends s where s.campaign_id = c.id and s.status = 'pending');
  return res;
end $$;
revoke all on function public.najm_inbox_campaign_take(text, integer) from public, authenticated;
grant execute on function public.najm_inbox_campaign_take(text, integer) to anon;

-- Asked right before one message is handed to the platform. True only once per send, and only while the campaign is
-- still running, its channel is on and the customer has not opted out.
create or replace function public.najm_inbox_campaign_go(p_secret text, p_send bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare s record; ok boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into s from najm_inbox_sends where id = p_send and status = 'pending' and tried_at is null for update;
  if s.id is null then return false; end if;
  select c.status = 'sending' and ch.active and ch.project_id = s.project_id and cv.project_id = s.project_id and not ct.no_campaigns into ok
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

create or replace function public.najm_inbox_campaign_mark(p_secret text, p_send bigint, p_ok boolean, p_error text, p_ext_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare s record; c record;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into s from najm_inbox_sends where id = p_send and status = 'pending' for update;
  if s.id is null then return false; end if;
  select * into c from najm_inbox_campaigns where id = s.campaign_id;
  if coalesce(p_ok, false) then
    update najm_inbox_sends set status = 'sent', sent_at = now(), error = '' where id = s.id;
    insert into najm_inbox_msgs(conv_id, project_id, dir, sender, author, body, ext_id) values (s.conv_id, s.project_id, 'out', 'system', 'campaign', c.body, nullif(left(coalesce(p_ext_id, ''), 300), ''))
      on conflict do nothing;
    update najm_inbox_convs set last_at = now(), last_text = left(c.body, 200), last_by = 'system' where id = s.conv_id;
  else
    update najm_inbox_sends set status = 'failed', error = left(coalesce(p_error, ''), 60) where id = s.id;
  end if;
  update najm_inbox_campaigns x set status = 'done', finished_at = now() where x.id = s.campaign_id and x.status = 'sending' and not exists (select 1 from najm_inbox_sends z where z.campaign_id = x.id and z.status = 'pending');
  return true;
end $$;
revoke all on function public.najm_inbox_campaign_mark(text, bigint, boolean, text, text) from public, authenticated;
grant execute on function public.najm_inbox_campaign_mark(text, bigint, boolean, text, text) to anon;
