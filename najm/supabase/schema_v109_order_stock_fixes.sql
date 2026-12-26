-- v109 (26 Dec 2026): two stock errors found in a full order-journey test on the QA store.
-- 1. Cancelling an order whose return was already restocked put the returned pieces back a second time.
--    A cancel now restocks only what no return has restocked yet, and a return decided on a cancelled
--    order (its stock already back) restocks nothing.
-- 2. Reopening a cancelled order (back to new, preparing, shipped or delivered) did not take its stock
--    again, so the pieces were sold without being counted. Reopening now takes the stock again (less any
--    pieces a return already put back), and is
--    refused with {"error":"stock"} when the stock is no longer there.
create or replace function public.najm_order_fulfill(p_ref text, p_status text, p_tracking text, p_carrier text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders; it record; bad text[] := '{}';
begin
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null or auth.uid() is null or not (najm_owns(o.project_id) or najm_member_edits(o.project_id)) then raise exception 'forbidden'; end if;
  if p_status not in ('new', 'preparing', 'shipped', 'delivered', 'cancelled') then raise exception 'bad status'; end if;
  if p_status = 'cancelled' and o.fulfillment <> 'cancelled' and o.stock_taken then
    for it in
      select i.key, greatest(i.q - coalesce((select sum(greatest(coalesce((x->>'qty')::int, 1), 1)) from najm_returns r, jsonb_array_elements(r.items) x
                                         where r.ref = o.ref and r.restocked and x->>'key' = i.key), 0), 0) as q
      from (select e->>'key' as key, sum(greatest(coalesce((e->>'qty')::int, 1), 1)) as q from jsonb_array_elements(o.items) e group by 1) i
      order by i.key
    loop
      if it.q > 0 then
        update najm_stock set qty = qty + it.q, updated_at = now() where project_id = o.project_id and key = it.key and track;
      end if;
    end loop;
    update najm_pay_orders set stock_taken = false where id = o.id;
  elsif p_status <> 'cancelled' and o.fulfillment = 'cancelled' and not o.stock_taken and o.status in ('paid', 'cod') then
    -- reopening: the pieces must still be there (less any a return already put back), checked per product and locked in key order
    for it in
      select n.key, n.q, k.qty as have from (select i.key, greatest(i.q - coalesce((select sum(greatest(coalesce((x->>'qty')::int, 1), 1)) from najm_returns r, jsonb_array_elements(r.items) x
                                         where r.ref = o.ref and r.restocked and x->>'key' = i.key), 0), 0) as q
      from (select e->>'key' as key, sum(greatest(coalesce((e->>'qty')::int, 1), 1)) as q from jsonb_array_elements(o.items) e group by 1) i) n
      join najm_stock k on k.project_id = o.project_id and k.key = n.key and k.track
      order by n.key for update of k
    loop
      if it.have < it.q then bad := bad || it.key; end if;
    end loop;
    if array_length(bad, 1) > 0 then return jsonb_build_object('error', 'stock', 'bad', to_jsonb(bad)); end if;
    for it in select n.key, n.q from (select i.key, greatest(i.q - coalesce((select sum(greatest(coalesce((x->>'qty')::int, 1), 1)) from najm_returns r, jsonb_array_elements(r.items) x
                                         where r.ref = o.ref and r.restocked and x->>'key' = i.key), 0), 0) as q
      from (select e->>'key' as key, sum(greatest(coalesce((e->>'qty')::int, 1), 1)) as q from jsonb_array_elements(o.items) e group by 1) i) n where n.q > 0 order by n.key loop
      update najm_stock set qty = qty - it.q, updated_at = now() where project_id = o.project_id and key = it.key and track;
    end loop;
    update najm_pay_orders set stock_taken = true where id = o.id;
  end if;
  update najm_pay_orders set fulfillment = p_status, tracking = nullif(left(coalesce(p_tracking, ''), 80), ''), carrier = nullif(left(coalesce(p_carrier, ''), 40), ''),
    delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end where id = o.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.najm_return_decide(p_id bigint, p_status text, p_amount numeric, p_restock boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r najm_returns; o najm_pay_orders; it jsonb;
begin
  select * into r from najm_returns where id = p_id for update;
  if r.id is null or auth.uid() is null or not (najm_owns(r.project_id) or najm_member_edits(r.project_id)) then raise exception 'forbidden'; end if;
  if p_status not in ('approved', 'rejected', 'refunded') then raise exception 'bad status'; end if;
  if r.status in ('rejected', 'refunded') then return jsonb_build_object('error', 'closed'); end if;
  select * into o from najm_pay_orders where ref = r.ref for update;
  if p_amount is not null and (p_amount < 0 or p_amount > o.total) then return jsonb_build_object('error', 'amount'); end if;
  -- a cancelled order already gave its stock back, so its return restocks nothing
  if coalesce(p_restock, false) and not r.restocked and p_status in ('approved', 'refunded') and o.stock_taken then
    for it in select * from jsonb_array_elements(r.items) loop
      update najm_stock set qty = qty + greatest(coalesce((it->>'qty')::int, 1), 1), updated_at = now() where project_id = r.project_id and key = it->>'key' and track;
    end loop;
    r.restocked := true;
  end if;
  update najm_returns set status = p_status, amount = case when p_status = 'refunded' then coalesce(p_amount, amount) else amount end, restocked = r.restocked,
    note = nullif(left(coalesce(p_note, ''), 400), ''), decided_at = now() where id = r.id;
  return jsonb_build_object('ok', true);
end $$;
