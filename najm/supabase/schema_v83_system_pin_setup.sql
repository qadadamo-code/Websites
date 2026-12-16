-- Owner-only PIN status and first setup. Existing PIN values and hashes are never returned.
create or replace function public.najm_system_pin_configured(p_project uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p.system_pin_hash is not null
  from public.najm_projects p
  where p.id = p_project and p.kind = 'system' and p.owner = auth.uid()
$$;
revoke all on function public.najm_system_pin_configured(uuid) from public, anon;
grant execute on function public.najm_system_pin_configured(uuid) to authenticated;

create or replace function public.najm_setup_system_pin(p_project uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare already_set boolean;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4,12}$' then raise exception 'INVALID_SYSTEM_PIN'; end if;
  select p.system_pin_hash is not null into already_set
  from public.najm_projects p
  where p.id = p_project and p.kind = 'system' and p.owner = auth.uid()
  for update;
  if not found then raise exception 'UNAUTHORIZED_SYSTEM_PIN'; end if;
  -- A second tab must not rotate a PIN created after it loaded the setup dialog.
  if not already_set then perform public.najm_set_pin(p_project, p_pin); end if;
end
$$;
revoke all on function public.najm_setup_system_pin(uuid, text) from public, anon;
grant execute on function public.najm_setup_system_pin(uuid, text) to authenticated;

