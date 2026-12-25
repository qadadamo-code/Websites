-- v96: remember what a customer attached (photo, voice note, video, file) so the team can open it. Additive.
-- The column najm_inbox_msgs.media already exists; this only lets the server fill it once for an incoming message.
create or replace function public.najm_inbox_media_set(p_secret text, p_msg bigint, p_media jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if coalesce(p_media->>'type', '') not in ('image', 'audio', 'video', 'file') or char_length(coalesce(p_media->>'ref', '')) not between 5 and 1500 then return false; end if;
  update najm_inbox_msgs set media = jsonb_build_object('type', p_media->>'type', 'ref', p_media->>'ref') where id = p_msg and dir = 'in' and media is null;
  return found;
end $$;
revoke all on function public.najm_inbox_media_set(text, bigint, jsonb) from public;
grant execute on function public.najm_inbox_media_set(text, bigint, jsonb) to anon, authenticated;
