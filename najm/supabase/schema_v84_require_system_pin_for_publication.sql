-- Apply after v83 and after deploying the editor PIN setup flow.
create or replace function public.najm_require_system_pin_for_publication() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.published is true and new.kind = 'system' and new.system_pin_hash is null then
    if tg_op = 'INSERT' then raise exception 'SYSTEM_PIN_REQUIRED'; end if;
    if old.published is not true or old.kind is distinct from 'system' then
      raise exception 'SYSTEM_PIN_REQUIRED';
    end if;
  end if;
  return new;
end
$$;
drop trigger if exists najm_require_system_pin_for_publication on public.najm_projects;
create trigger najm_require_system_pin_for_publication
before insert or update of published, kind on public.najm_projects
for each row execute function public.najm_require_system_pin_for_publication();
