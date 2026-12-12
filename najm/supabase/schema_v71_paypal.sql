-- v71: PayPal checkout for site stores, through the owner's own PayPal business account (REST app client id and
-- secret, kept in the vault like every connection). The money goes straight to the owner. An order is marked paid
-- only after the server captures it at PayPal with the owner's credentials and the amount, currency and our order
-- reference all match. PayPal does not settle Egyptian pounds or Gulf currencies, so it is offered only when the
-- store currency is one PayPal takes here.

alter table public.najm_connections drop constraint if exists najm_connections_kind_check;
alter table public.najm_connections add constraint najm_connections_kind_check
  check (kind = any (array['telegram','slack','stripe','github','resend','twilio','hubspot','odoo','gitlab','bitbucket','sendgrid','mailgun','paypal']));

alter table public.najm_pay_orders add column if not exists paypal_order text;

-- Is the owner's PayPal connected, allowed (paid plan, like Paymob and Stripe) and in a currency PayPal takes?
create or replace function public.najm_paypal_on(p_project uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (select 1 from najm_connections c join najm_projects p on p.id = c.project_id join najm_profiles f on f.id = p.owner
    where c.project_id = p_project and c.kind = 'paypal' and (f.is_admin or najm_effective_plan(f.plan, f.plan_expires_at) <> 'free'))
    and coalesce((select currency from najm_store where project_id = p_project), 'EGP') in ('USD', 'EUR', 'GBP', 'CAD', 'AUD');
end $$;
revoke execute on function public.najm_paypal_on(uuid) from public, anon, authenticated;

-- Add PayPal beside Stripe in the checkout functions (their other lines stay as they are).
do $$
declare fixes text[][] := array[
  array['public.najm_store_public(text)', $a$'stripe', najm_stripe_on(p.id),$a$, $a$'stripe', najm_stripe_on(p.id), 'paypal', najm_paypal_on(p.id),$a$],
  array['public.najm_store_site(text,text,text,text[])', $a$'stripe', najm_stripe_on(p.id),$a$, $a$'stripe', najm_stripe_on(p.id), 'paypal', najm_paypal_on(p.id),$a$],
  array['public.najm_store_place(text,text,text,jsonb,jsonb,jsonb,text,text,text,boolean)', $a$p_method not in ('card', 'cod', 'stripe')$a$, $a$p_method not in ('card', 'cod', 'stripe', 'paypal')$a$],
  array['public.najm_store_place(text,text,text,jsonb,jsonb,jsonb,text,text,text,boolean)', $a$  if p_method = 'stripe' and not najm_stripe_on(p.id) then return jsonb_build_object('error', 'stripe_off'); end if;$a$,
    $a$  if p_method = 'stripe' and not najm_stripe_on(p.id) then return jsonb_build_object('error', 'stripe_off'); end if;
  if p_method = 'paypal' and not najm_paypal_on(p.id) then return jsonb_build_object('error', 'paypal_off'); end if;$a$],
  array['public.najm_store_place(text,text,text,jsonb,jsonb,jsonb,text,text,text,boolean)', $a$case when p_method in ('cod', 'stripe') then p_method end$a$, $a$case when p_method in ('cod', 'stripe', 'paypal') then p_method end$a$]
];
  i int; d text; nd text;
begin
  for i in 1 .. array_length(fixes, 1) loop
    d := pg_get_functiondef(fixes[i][1]::regprocedure);
    nd := replace(d, fixes[i][2], fixes[i][3]);
    if nd = d then raise exception 'v71: pattern % not found in %', i, fixes[i][1]; end if;
    execute nd;
  end loop;
end $$;

create or replace function public.najm_paypal_set(p_secret text, p_ref text, p_order text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_order !~ '^[A-Z0-9]{10,40}$' then raise exception 'bad order'; end if;
  update najm_pay_orders set paypal_order = p_order where ref = p_ref and method = 'paypal' and status = 'pending' and paypal_order is null;
end $$;
revoke execute on function public.najm_paypal_set(text, text, text) from public;
grant execute on function public.najm_paypal_set(text, text, text) to anon, authenticated;

create or replace function public.najm_paypal_pending(p_secret text, p_ref text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('ref', o.ref, 'project_id', o.project_id, 'order', o.paypal_order) order by o.id)
    from (select * from najm_pay_orders x where x.method = 'paypal' and x.status = 'pending' and x.paypal_order is not null
      and (case when p_ref is null then x.created_at > now() - interval '3 days' else x.ref = p_ref end) order by x.id limit 200) o), '[]'::jsonb);
end $$;
revoke execute on function public.najm_paypal_pending(text, text) from public;
grant execute on function public.najm_paypal_pending(text, text) to anon, authenticated;

-- Marks a PayPal order paid after the server captured it (amount in minor units, currency, our reference all match).
create or replace function public.najm_paypal_mark(p_secret text, p_ref text, p_order text, p_paid boolean, p_amount_minor bigint, p_currency text, p_txn text, p_failed boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null or o.method <> 'paypal' then return jsonb_build_object('error', 'none'); end if;
  if o.status = 'paid' then return jsonb_build_object('status', 'paid', 'new', false); end if;
  if o.paypal_order is distinct from p_order then return jsonb_build_object('status', 'mismatch', 'new', false); end if;
  if p_paid and p_amount_minor = round(o.total * 100) and upper(coalesce(p_currency, '')) = o.currency then
    update najm_pay_orders set status = 'paid', txn_id = left(coalesce(nullif(p_txn, ''), p_order), 80), paid_at = now() where id = o.id;
    perform najm_store_take(o.id);
    insert into najm_events(project_id, owner, type, data, total)
    values (o.project_id, o.owner, 'order', jsonb_build_object('paid', true, 'ref', o.ref, 'method', 'paypal', 'verified', o.verified,
      'items', o.items, 'name', o.customer->>'name', 'phone', o.customer->>'phone', 'email', o.customer->>'email', 'address', o.customer->>'address', 'notes', o.customer->>'notes',
      'zone', o.zone, 'coupon', o.coupon, 'discount', o.discount, 'shipping', o.shipping, 'tax', o.tax, 'currency', o.currency), o.total);
    return jsonb_build_object('status', 'paid', 'new', true);
  end if;
  if p_failed then update najm_pay_orders set status = 'failed' where id = o.id and status = 'pending'; return jsonb_build_object('status', 'failed', 'new', false); end if;
  return jsonb_build_object('status', case when p_paid then 'mismatch' else 'pending' end, 'new', false);
end $$;
revoke execute on function public.najm_paypal_mark(text, text, text, boolean, bigint, text, text, boolean) from public;
grant execute on function public.najm_paypal_mark(text, text, text, boolean, bigint, text, text, boolean) to anon, authenticated;
