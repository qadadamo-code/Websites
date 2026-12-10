-- v21: a paid plan covers a set number of built sites (start 1, pro 1, business 5).
-- NOT APPLIED YET: apply together with the production release of the site limit.
-- The app already refuses the build (api/generate) and the copy (dashboard); this closes direct writes.
create or replace function public.najm_site_limit() returns trigger language plpgsql security definer set search_path=public as $$
declare pf record; lim int; n int;
begin
  if new.html is null or (tg_op = 'UPDATE' and old.html is not null) then return new; end if;
  select plan, is_admin, plan_expires_at into pf from najm_profiles where id = new.owner;
  if pf is null or pf.is_admin or pf.plan_expires_at is not null and pf.plan_expires_at <= now() then return new; end if;
  lim := case pf.plan when 'start' then 1 when 'pro' then 1 when 'business' then 5 else null end;
  if lim is null then return new; end if;
  select count(*) into n from najm_projects where owner = new.owner and html is not null and archived_at is null and id <> new.id;
  if n >= lim then raise exception 'SITE_LIMIT'; end if;
  return new;
end $$;
create or replace trigger najm_site_limit before insert or update of html on public.najm_projects for each row execute function public.najm_site_limit();
