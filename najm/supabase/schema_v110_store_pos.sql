-- v110 (26 Dec 2026): a point of sale for the owner's shop. The owner (or an editor, or a member with the
-- orders or products-and-stock role) sells to a customer standing in front of them: the pieces come out of
-- the branch they pick, and the sale is saved as a paid, delivered order (method 'pos') so it shows in the
-- orders list, the sales report, profit and the invoice like any other order. Nothing reaches the customer.
create or replace function public.najm_pos_sale(p_project uuid, p_items jsonb, p_branch text, p_pay text, p_discount numeric, p_customer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  owner_id uuid; cur text; it record; bad text[] := '{}'; lines jsonb := '[]'::jsonb; sub numeric := 0; disc numeric; tot numeric;
  br text := nullif(left(trim(coalesce(p_branch, '')), 60), ''); pay text := case when p_pay = 'card' then 'card' else 'cash' end;
  ref text := 'nj' || substr(md5(random()::text || clock_timestamp()::text || coalesce(auth.uid()::text, '')), 1, 14);
  have int;
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_member_edits(p_project) or najm_member_has(p_project, 'orders') or najm_member_has(p_project, 'store')) then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then return jsonb_build_object('error', 'items'); end if;
  select p.owner into owner_id from najm_projects p where p.id = p_project;
  select coalesce(s.currency, 'EGP') into cur from najm_store s where s.project_id = p_project;
  -- clean lines: a name, a price from 0 to 500,000 and a quantity from 1 to 999; the stock key comes from the app
  -- (the same key the checkout uses: name, and option after " / "), or the lower-cased name when it is missing
  for it in
    select left(trim(coalesce(e->>'key', '')), 160) as key, left(trim(coalesce(e->>'name', '')), 120) as name, nullif(left(trim(coalesce(e->>'variant', '')), 60), '') as variant,
           round(coalesce((e->>'price')::numeric, -1), 2) as price, coalesce((e->>'qty')::int, 0) as qty
    from jsonb_array_elements(p_items) e
  loop
    if it.name = '' or it.price < 0 or it.price > 500000 or it.qty < 1 or it.qty > 999 then return jsonb_build_object('error', 'items'); end if;
    lines := lines || (jsonb_build_object('key', coalesce(nullif(it.key, ''), left(lower(regexp_replace(case when it.variant is null then it.name else it.name || ' / ' || it.variant end, '\s+', ' ', 'g')), 160)),
      'name', it.name, 'price', it.price, 'qty', it.qty) || case when it.variant is null then '{}'::jsonb else jsonb_build_object('variant', it.variant) end);
    sub := sub + it.price * it.qty;
  end loop;
  disc := least(greatest(round(coalesce(p_discount, 0), 2), 0), sub);
  tot := sub - disc;
  -- stock: every tracked product must have the pieces, in the chosen branch when the product keeps branch quantities;
  -- the rows are locked in key order first, so two sales at once cannot both take the last piece
  perform 1 from najm_stock where project_id = p_project and track and key in (select x->>'key' from jsonb_array_elements(lines) x) order by key for update;
  for it in
    select l.key, sum((l.x->>'qty')::int) as q, k.qty as total, k.branch_qty as bq
    from (select x->>'key' as key, x from jsonb_array_elements(lines) x) l
    join najm_stock k on k.project_id = p_project and k.key = l.key and k.track
    group by l.key, k.qty, k.branch_qty order by l.key
  loop
    have := case when br is not null and it.bq ? br then coalesce((it.bq->>br)::int, 0) else it.total end;
    if have < it.q then bad := bad || it.key; end if;
  end loop;
  if array_length(bad, 1) > 0 then return jsonb_build_object('error', 'stock', 'bad', to_jsonb(bad)); end if;
  for it in select x->>'key' as key, sum((x->>'qty')::int) as q from jsonb_array_elements(lines) x group by 1 order by 1 loop
    update najm_stock set
      branch_qty = case when br is not null and branch_qty ? br then jsonb_set(branch_qty, array[br], to_jsonb(coalesce((branch_qty->>br)::int, 0) - it.q)) else branch_qty end,
      qty = case when br is not null and branch_qty ? br then qty else qty - it.q end,
      updated_at = now()
    where project_id = p_project and key = it.key and track;
  end loop;
  insert into najm_pay_orders(ref, project_id, owner, items, total, subtotal, discount, shipping, tax, currency, status, method, fulfillment, stock_taken, verified, paid_at, delivered_at, customer)
  values (ref, p_project, owner_id, lines, tot, sub, disc, 0, 0, cur, 'paid', 'pos', 'delivered', true, true, now(), now(),
    jsonb_strip_nulls(jsonb_build_object('name', nullif(left(trim(coalesce(p_customer->>'name', '')), 80), ''), 'phone', nullif(left(regexp_replace(coalesce(p_customer->>'phone', ''), '[^0-9+]', '', 'g'), 20), ''),
      'branch', br, 'pay', pay, 'by', auth.uid())));
  return jsonb_build_object('ok', true, 'ref', ref, 'total', tot);
end $$;
revoke all on function public.najm_pos_sale(uuid, jsonb, text, text, numeric, jsonb) from public, anon;
grant execute on function public.najm_pos_sale(uuid, jsonb, text, text, numeric, jsonb) to authenticated;

-- the sales report counts shop sales on their own, apart from online card payments
do $$
declare d text; nd text;
begin
  d := pg_get_functiondef('public.najm_store_report(uuid,integer)'::regprocedure);
  nd := replace(d, $r$'card', (select count(*) from o where status = 'paid'),$r$, $r$'card', (select count(*) from o where status = 'paid' and coalesce(method, '') <> 'pos'), 'pos', (select count(*) from o where method = 'pos'),$r$);
  if nd = d then raise exception 'najm_store_report: card count not found'; end if;
  execute nd;
end $$;
