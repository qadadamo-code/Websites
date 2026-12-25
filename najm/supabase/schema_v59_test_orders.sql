-- NAJM v59: test orders. An order paid with the owner's Paymob or Stripe test keys is marked as a test, shown with a
-- "test" label, and can be cleared in one step, so trying the checkout never mixes with real sales.
alter table public.najm_pay_orders add column if not exists test boolean not null default false;

create or replace function public.najm_pay_mark_test(p_secret text, p_ref text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_pay_orders set test = true where ref = p_ref and status = 'pending';
  return found;
end $$;
revoke all on function public.najm_pay_mark_test(text, text) from public, authenticated;
grant execute on function public.najm_pay_mark_test(text, text) to anon;

-- every order event of a test order carries test: true, whichever function writes it
create or replace function public.najm_events_test_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type = 'order' and coalesce(new.data->>'ref', '') <> '' and exists (select 1 from najm_pay_orders where ref = new.data->>'ref' and test) then
    new.data := new.data || jsonb_build_object('test', true);
  end if;
  return new;
end $$;
drop trigger if exists najm_events_test_flag on public.najm_events;
create trigger najm_events_test_flag before insert on public.najm_events for each row execute function public.najm_events_test_flag();

create or replace function public.najm_clear_test_orders(p_project uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ev int; po int;
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'OWNER_ONLY'; end if;
  with g as (delete from najm_events where project_id = p_project and type = 'order' and data->>'test' = 'true' returning 1) select count(*) into ev from g;
  with g as (delete from najm_pay_orders where project_id = p_project and test returning 1) select count(*) into po from g;
  return jsonb_build_object('events', ev, 'orders', po);
end $$;
revoke all on function public.najm_clear_test_orders(uuid) from public, anon;
grant execute on function public.najm_clear_test_orders(uuid) to authenticated;
