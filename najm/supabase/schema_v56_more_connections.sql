-- NAJM v56: three more services connected with the owner's own accounts (Resend email, Twilio SMS, HubSpot contacts),
-- and reading a connection by the published site's address, for site sign-in codes sent from the owner's own accounts.

alter table public.najm_connections drop constraint if exists najm_connections_kind_check;
alter table public.najm_connections add constraint najm_connections_kind_check check (kind in ('telegram', 'slack', 'stripe', 'github', 'resend', 'twilio', 'hubspot'));

create or replace function public.najm_connection_secret_slug(p_secret text, p_slug text, p_kind text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pid uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  -- only the two services that send sign-in codes for a site may be read this way
  if p_kind not in ('resend', 'twilio') then return null; end if;
  select id into pid from najm_projects where slug = p_slug and published and archived_at is null limit 1;
  if pid is null then return null; end if;
  return najm_connection_secret(p_secret, pid, p_kind);
end $$;
revoke all on function public.najm_connection_secret_slug(text, text, text) from public;
grant execute on function public.najm_connection_secret_slug(text, text, text) to anon, authenticated;
