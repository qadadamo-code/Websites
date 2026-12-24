-- v98: find a connected channel by the account it belongs to. TikTok sends every business's messages to one address
-- per app, so the notification names the account and the server looks its channel up (server only). Additive.
create or replace function public.najm_inbox_channel_find(p_secret text, p_kind text, p_external text) returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if coalesce(p_external, '') = '' then return null; end if;
  return (select id from najm_inbox_channels where kind = p_kind and external_id = p_external and active limit 1);
end $$;
revoke all on function public.najm_inbox_channel_find(text, text, text) from public;
grant execute on function public.najm_inbox_channel_find(text, text, text) to anon, authenticated;
