-- NAJM v58: data retention. The owner chooses how long visitor messages, WhatsApp clicks, visits and bookings are kept;
-- a nightly sweep deletes older ones. Orders and reviews are never deleted by this (orders are needed for accounts).
alter table public.najm_projects add column if not exists retain_days int check (retain_days is null or retain_days in (30, 90, 180, 365, 730));

create or replace function public.najm_set_retention(p_project uuid, p_days int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'OWNER_ONLY'; end if;
  if p_days is not null and p_days not in (30, 90, 180, 365, 730) then raise exception 'BAD_DAYS'; end if;
  update najm_projects set retain_days = p_days where id = p_project;
  return p_days;
end $$;
revoke all on function public.najm_set_retention(uuid, int) from public, anon;
grant execute on function public.najm_set_retention(uuid, int) to authenticated;

-- nightly: returns how many rows were deleted
create or replace function public.najm_retention_sweep(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ev int := 0; ht int := 0;
begin
  if not najm_secret_ok(p_secret) then raise exception 'BAD_SECRET'; end if;
  with gone as (
    delete from najm_events e using najm_projects p
    where e.project_id = p.id and p.retain_days is not null and e.type not in ('order', 'review')
      and e.created_at < now() - make_interval(days => p.retain_days)
    returning 1)
  select count(*) into ev from gone;
  with gone as (
    delete from najm_heat h using najm_projects p
    where h.project_id = p.id and p.retain_days is not null and h.at < now() - make_interval(days => p.retain_days)
    returning 1)
  select count(*) into ht from gone;
  return jsonb_build_object('events', ev, 'heat', ht);
end $$;
revoke all on function public.najm_retention_sweep(text) from public, anon, authenticated;
grant execute on function public.najm_retention_sweep(text) to anon;
