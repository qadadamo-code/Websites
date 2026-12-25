-- v23: online payments inside published sites (Paymob). Run once in the SQL editor.
-- The owner's Paymob keys live in najm_pay_keys. No policy exposes that table: the browser
-- never reads the secret key or the HMAC secret back. Only the server (with the cron secret) can.

create table if not exists najm_pay_keys (
  project_id uuid primary key references najm_projects(id) on delete cascade,
  owner uuid not null,
  provider text not null default 'paymob',
  public_key text,
  secret_key text,
  hmac_secret text,
  integration_ids int[] not null default '{}',
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table najm_pay_keys enable row level security;

create table if not exists najm_pay_orders (
  id bigint generated always as identity primary key,
  ref text not null unique,
  project_id uuid not null references najm_projects(id) on delete cascade,
  owner uuid not null,
  items jsonb not null default '[]',
  total numeric not null,
  currency text not null default 'EGP',
  customer jsonb not null default '{}',
  verified boolean not null default false,
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  intention_id text,
  txn_id text,
  method text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists najm_pay_orders_project on najm_pay_orders(project_id, created_at desc);
alter table najm_pay_orders enable row level security;
drop policy if exists najm_pay_orders_owner on najm_pay_orders;
create policy najm_pay_orders_owner on najm_pay_orders for select using (najm_owns(project_id));

-- Owner: save keys. An empty secret or HMAC keeps the saved one, so the form never has to show it.
create or replace function najm_pay_keys_save(p_project uuid, p_public text, p_secret text, p_hmac text, p_integrations int[], p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  if coalesce(array_length(p_integrations, 1), 0) > 8 then raise exception 'too many'; end if;
  insert into najm_pay_keys(project_id, owner, public_key, secret_key, hmac_secret, integration_ids, enabled, updated_at)
  values (p_project, uid, nullif(trim(p_public), ''), nullif(trim(p_secret), ''), nullif(trim(p_hmac), ''), coalesce(p_integrations, '{}'), coalesce(p_enabled, false), now())
  on conflict (project_id) do update set
    public_key = coalesce(nullif(trim(p_public), ''), najm_pay_keys.public_key),
    secret_key = coalesce(nullif(trim(p_secret), ''), najm_pay_keys.secret_key),
    hmac_secret = coalesce(nullif(trim(p_hmac), ''), najm_pay_keys.hmac_secret),
    integration_ids = coalesce(p_integrations, najm_pay_keys.integration_ids),
    enabled = coalesce(p_enabled, false), updated_at = now();
  return najm_pay_keys_status(p_project);
end $$;

-- Owner: what is saved, without the secrets themselves.
create or replace function najm_pay_keys_status(p_project uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k najm_pay_keys;
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  select * into k from najm_pay_keys where project_id = p_project;
  return jsonb_build_object('enabled', coalesce(k.enabled, false), 'public_key', k.public_key,
    'integration_ids', coalesce(to_jsonb(k.integration_ids), '[]'::jsonb),
    'secret_hint', case when k.secret_key is null then null else '…' || right(k.secret_key, 4) end,
    'has_hmac', k.hmac_secret is not null, 'updated_at', k.updated_at);
end $$;

-- Public: does this published site take online payments? (true only when complete and the owner's plan is paid)
create or replace function najm_pay_enabled(p_slug text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from najm_projects p join najm_pay_keys k on k.project_id = p.id join najm_profiles f on f.id = p.owner
    where p.slug = lower(p_slug) and p.published and p.archived_at is null and k.enabled
      and k.public_key is not null and k.secret_key is not null and k.hmac_secret is not null
      and coalesce(array_length(k.integration_ids, 1), 0) > 0
      and (f.is_admin or najm_effective_plan(f.plan, f.plan_expires_at) <> 'free'))
$$;

-- Server: keys and page text for a published site, to start a payment.
create or replace function najm_pay_site(p_secret text, p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p najm_projects; k najm_pay_keys;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_pay_enabled(p_slug) then return null; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published;
  select * into k from najm_pay_keys where project_id = p.id;
  return jsonb_build_object('project_id', p.id, 'name', p.name, 'html', p.html, 'public_key', k.public_key,
    'secret_key', k.secret_key, 'integration_ids', to_jsonb(k.integration_ids));
end $$;

-- Server: record a new pending order. At most 30 new orders per site per 10 minutes.
create or replace function najm_pay_create(p_secret text, p_slug text, p_ref text, p_items jsonb, p_total numeric, p_customer jsonb, p_verified boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p najm_projects; n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null then raise exception 'not found'; end if;
  select count(*) into n from najm_pay_orders where project_id = p.id and created_at > now() - interval '10 minutes';
  if n >= 30 then return jsonb_build_object('error', 'rate'); end if;
  if pg_column_size(p_items) > 12000 or pg_column_size(p_customer) > 2000 then raise exception 'too large'; end if;
  insert into najm_pay_orders(ref, project_id, owner, items, total, customer, verified)
  values (p_ref, p.id, p.owner, p_items, p_total, p_customer, coalesce(p_verified, false));
  return jsonb_build_object('ok', true);
end $$;

create or replace function najm_pay_set_intention(p_secret text, p_ref text, p_intention text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_pay_orders set intention_id = p_intention where ref = p_ref;
end $$;

-- Server: the HMAC secret of the site an order belongs to (to check Paymob's callback).
create or replace function najm_pay_hmac(p_secret text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o najm_pay_orders; k najm_pay_keys; s text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref;
  if o.id is null then return null; end if;
  select * into k from najm_pay_keys where project_id = o.project_id;
  select slug into s from najm_projects where id = o.project_id;
  return jsonb_build_object('hmac', k.hmac_secret, 'total', o.total, 'status', o.status, 'slug', s);
end $$;

-- Server: mark an order paid or failed after a checked callback. Paid once; the amount must match.
-- A paid order also lands in the owner's orders list (najm_events) like any other order.
create or replace function najm_pay_mark(p_secret text, p_ref text, p_success boolean, p_amount_cents bigint, p_txn text, p_method text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o najm_pay_orders;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref for update;
  if o.id is null then return jsonb_build_object('error', 'none'); end if;
  if o.status = 'paid' then return jsonb_build_object('status', 'paid', 'new', false); end if;
  if p_success and p_amount_cents = round(o.total * 100) then
    update najm_pay_orders set status = 'paid', txn_id = p_txn, method = left(p_method, 40), paid_at = now() where id = o.id;
    insert into najm_events(project_id, owner, type, data, total)
    values (o.project_id, o.owner, 'order', jsonb_build_object('paid', true, 'ref', o.ref, 'method', left(p_method, 40), 'verified', o.verified,
      'items', o.items, 'name', o.customer->>'name', 'phone', o.customer->>'phone', 'address', o.customer->>'address', 'notes', o.customer->>'notes'), o.total);
    return jsonb_build_object('status', 'paid', 'new', true);
  end if;
  if not p_success then update najm_pay_orders set status = 'failed', txn_id = p_txn where id = o.id and status = 'pending'; end if;
  return jsonb_build_object('status', case when p_success then 'mismatch' else 'failed' end, 'new', false);
end $$;

-- Public: the order page shown to the customer after paying. The reference is random and unguessable.
create or replace function najm_pay_status(p_ref text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', o.status, 'total', o.total, 'currency', o.currency, 'items', o.items,
    'name', o.customer->>'name', 'created_at', o.created_at, 'paid_at', o.paid_at, 'site', p.name, 'slug', p.slug)
  from najm_pay_orders o join najm_projects p on p.id = o.project_id where o.ref = p_ref
$$;

revoke all on function najm_pay_keys_save(uuid, text, text, text, int[], boolean) from public, anon;
grant execute on function najm_pay_keys_save(uuid, text, text, text, int[], boolean) to authenticated;
revoke all on function najm_pay_keys_status(uuid) from public, anon;
grant execute on function najm_pay_keys_status(uuid) to authenticated;
grant execute on function najm_pay_enabled(text) to anon, authenticated;
grant execute on function najm_pay_status(text) to anon, authenticated;
