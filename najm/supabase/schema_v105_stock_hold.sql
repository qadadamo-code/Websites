-- v105: online-payment orders hold their stock while the visitor pays.
-- Before: a card, Stripe or PayPal order waited as 'pending' without touching najm_stock, so two
-- visitors could both open checkout for the last piece and both pay (COM-03).
-- Now: a pending online order younger than 45 minutes counts against the stock that najm_store_place
-- offers to the next order. Stock itself still moves only once, when the payment is confirmed
-- (najm_store_take), so a hold that is never paid simply lapses and nothing has to be put back.
-- A payment that arrives after its hold lapsed and finds too little stock is still honoured (the money
-- was taken), and the owner is told at once so they can call the customer.
-- najm_pay_release ends a hold at once when the payment provider refused to open checkout.

create or replace function public.najm_store_place(p_secret text, p_slug text, p_ref text, p_items jsonb, p_amounts jsonb, p_customer jsonb, p_coupon text, p_zone text, p_method text, p_verified boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p najm_projects; n int; r record; bad text[] := '{}'; have int; held int; c najm_site_coupons; oid bigint; tot numeric := (p_amounts->>'total')::numeric;
  cur text; remind boolean := coalesce(p_customer->>'remind', '') = 'true'; cust jsonb := p_customer - 'remind';
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_method not in ('card', 'cod', 'stripe', 'paypal') then raise exception 'bad method'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then raise exception 'not found'; end if;
  if p_method = 'cod' and not najm_store_cod(p_slug) then return jsonb_build_object('error', 'cod_off'); end if;
  if p_method = 'stripe' and not najm_stripe_on(p.id) then return jsonb_build_object('error', 'stripe_off'); end if;
  if p_method = 'paypal' and not najm_paypal_on(p.id) then return jsonb_build_object('error', 'paypal_off'); end if;
  cur := coalesce((select currency from najm_store where project_id = p.id), 'EGP');
  if p_method = 'card' and cur <> 'EGP' then return jsonb_build_object('error', 'currency'); end if;
  select count(*) into n from najm_pay_orders where project_id = p.id and created_at > now() - interval '10 minutes';
  if n >= 30 then return jsonb_build_object('error', 'rate'); end if;
  if pg_column_size(p_items) > 14000 or pg_column_size(p_customer) > 2000 then raise exception 'too large'; end if;
  -- one check per stock key, with the quantities of repeated lines added together, keys in a fixed order
  -- so two orders lock the same rows in the same order
  for r in
    select it->>'key' as k, min(it->>'name') as nm, sum(greatest(coalesce((it->>'qty')::int, 1), 1)) as want
    from jsonb_array_elements(p_items) it group by 1 order by 1
  loop
    have := null;
    select qty into have from najm_stock where project_id = p.id and key = r.k and track for update;
    if have is not null then
      select coalesce(sum(greatest(coalesce((x->>'qty')::int, 1), 1)), 0) into held
      from najm_pay_orders o, jsonb_array_elements(o.items) x
      where o.project_id = p.id and o.status = 'pending' and not coalesce(o.stock_taken, false)
        and o.created_at > now() - interval '45 minutes' and x->>'key' = r.k;
      if have - held < r.want then bad := bad || r.nm; end if;
    end if;
  end loop;
  if array_length(bad, 1) > 0 then return jsonb_build_object('error', 'stock', 'bad', to_jsonb(bad)); end if;
  if coalesce(p_coupon, '') <> '' then
    select * into c from najm_site_coupons where project_id = p.id and code = p_coupon for update;
    if c.id is null or not c.enabled or (c.max_uses is not null and c.used >= c.max_uses) or (c.starts_at is not null and now() < c.starts_at) or (c.ends_at is not null and now() > c.ends_at)
      or (c.once_per_phone and exists (select 1 from najm_site_coupon_uses u where u.coupon_id = c.id and u.phone = cust->>'phone')) then
      return jsonb_build_object('error', 'coupon');
    end if;
  end if;
  insert into najm_pay_orders(ref, project_id, owner, items, total, currency, customer, verified, status, method, subtotal, discount, shipping, tax, coupon, zone, remind_ok)
  values (p_ref, p.id, p.owner, p_items, tot, cur, cust, coalesce(p_verified, false), case when p_method = 'cod' then 'cod' else 'pending' end, case when p_method in ('cod', 'stripe', 'paypal') then p_method end,
    (p_amounts->>'subtotal')::numeric, coalesce((p_amounts->>'discount')::numeric, 0), coalesce((p_amounts->>'shipping')::numeric, 0), coalesce((p_amounts->>'tax')::numeric, 0), nullif(p_coupon, ''), nullif(left(coalesce(p_zone, ''), 60), ''),
    remind and p_method <> 'cod' and coalesce(cust->>'email', '') <> '')
  returning id into oid;
  if p_method = 'cod' then
    perform najm_store_take(oid);
    insert into najm_events(project_id, owner, type, data, total)
    values (p.id, p.owner, 'order', jsonb_build_object('paid', false, 'cod', true, 'ref', p_ref, 'method', 'cod', 'verified', coalesce(p_verified, false), 'items', p_items,
      'name', cust->>'name', 'phone', cust->>'phone', 'email', cust->>'email', 'address', cust->>'address', 'notes', cust->>'notes',
      'zone', p_zone, 'coupon', nullif(p_coupon, ''), 'discount', p_amounts->'discount', 'shipping', p_amounts->'shipping', 'tax', p_amounts->'tax', 'currency', cur), tot);
  end if;
  return jsonb_build_object('ok', true, 'currency', cur);
end $$;

create or replace function public.najm_store_take(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders; it jsonb; low int; st najm_stock; want int; left_qty int; cid bigint; short text[] := '{}';
begin
  select * into o from najm_pay_orders where id = p_order for update;
  if o.id is null or o.stock_taken then return; end if;
  select coalesce((select low_stock from najm_store where project_id = o.project_id), 3) into low;
  for it in select * from jsonb_array_elements(o.items) loop
    st := null;
    want := greatest(coalesce((it->>'qty')::int, 1), 1);
    select * into st from najm_stock where project_id = o.project_id and key = it->>'key' and track for update;
    if st.key is not null then
      if st.qty < want then short := short || st.name; end if;
      left_qty := greatest(st.qty - want, 0);
      update najm_stock set qty = left_qty, updated_at = now() where project_id = o.project_id and key = st.key;
      if left_qty <= low then
        perform najm_notify(o.owner, 'stock', left('مخزون منخفض: ' || st.name, 120), 'باقي ' || left_qty || ' فقط من ' || st.name, '/p/' || o.project_id::text || '?tab=store');
      end if;
    end if;
  end loop;
  if array_length(short, 1) > 0 then
    perform najm_notify(o.owner, 'stock', left('طلب مدفوع أكبر من المخزون: ' || o.ref, 120),
      'الطلب ' || o.ref || ' دُفع بعد انتهاء حجزه، والكمية المتاحة أقل من المطلوب في: ' || array_to_string(short, '، ') || '. تواصل مع العميل لتوفير القطعة أو رد المبلغ.',
      '/p/' || o.project_id::text || '?tab=store');
  end if;
  if o.coupon is not null then
    update najm_site_coupons set used = used + 1 where project_id = o.project_id and code = o.coupon returning id into cid;
    if cid is not null then insert into najm_site_coupon_uses(coupon_id, ref, phone) values (cid, o.ref, o.customer->>'phone') on conflict do nothing; end if;
  end if;
  update najm_pay_orders set stock_taken = true where id = o.id;
end $$;

-- the payment provider refused to open checkout for this order: end its hold now instead of in 45 minutes
create or replace function public.najm_pay_release(p_secret text, p_ref text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_pay_orders set status = 'failed' where ref = p_ref and status = 'pending' and not coalesce(stock_taken, false) and txn_id is null;
  return found;
end $$;

revoke all on function public.najm_pay_release(text, text) from public, authenticated;
grant execute on function public.najm_pay_release(text, text) to anon;
revoke all on function public.najm_store_take(bigint) from public, anon, authenticated;
