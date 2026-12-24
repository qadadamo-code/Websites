-- v95: public comments (Instagram, Facebook Page) inside the inbox. Additive.
-- A comment thread is a conversation whose contact key starts with "c:" followed by the top comment's id.
alter table public.najm_inbox_settings add column if not exists comments_ai boolean not null default false;

-- Does the owner let the assistant answer public comments? Off unless they turned it on (server only).
create or replace function public.najm_inbox_comments_ai(p_secret text, p_project uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select s.comments_ai from najm_inbox_settings s where s.project_id = p_project), false);
end $$;
revoke all on function public.najm_inbox_comments_ai(text, uuid) from public;
grant execute on function public.najm_inbox_comments_ai(text, uuid) to anon, authenticated;

-- Campaigns never go to comment threads: a campaign text would be posted in public under the comment.
create or replace function public.najm_inbox_audience(p_channel uuid, p_tag text) returns table (conv_id uuid, ext text)
language sql stable security definer set search_path = public as $$
  select cv.id, c.external_id from najm_inbox_contacts c
    join najm_inbox_channels ch on ch.id = c.channel_id
    join najm_inbox_convs cv on cv.contact_id = c.id
  where c.channel_id = p_channel and ch.active and not c.no_campaigns and c.external_id not like 'c:%'
    and (coalesce(p_tag, '') = '' or p_tag = any(c.tags) or p_tag = any(cv.tags))
    and (ch.kind not in ('messenger', 'instagram') or exists (
      select 1 from najm_inbox_msgs m where m.conv_id = cv.id and m.dir = 'in' and m.created_at >= now() - interval '23 hours'))
  order by c.last_seen desc limit 2000
$$;
revoke all on function public.najm_inbox_audience(uuid, text) from public, anon, authenticated;
