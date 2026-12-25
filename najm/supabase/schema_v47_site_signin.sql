-- v47 (11 Dec 2026): more ways for a site's customers to sign in. Google (switches on with Najm's Google OAuth keys),
-- and an optional second step: a customer who signs in with a password can ask for a one-time code every time.

alter table public.najm_site_customers add column if not exists two_step boolean not null default false;
alter table public.najm_site_customers add column if not exists google_sub text;
create unique index if not exists najm_site_customers_google on public.najm_site_customers(project_id, google_sub) where google_sub is not null;

-- Password sign-in (v33), now stopping before the session when the customer asked for a second step.
create or replace function public.najm_site_password_login(p_secret text, p_slug text, p_login text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c najm_site_customers; l text := lower(btrim(coalesce(p_login, ''))); digits text := regexp_replace(coalesce(p_login, ''), '[^0-9]', '', 'g');
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_site_accounts_enabled(p_slug) then return '{"error":"off"}'::jsonb; end if;
  select cu.* into c from najm_site_customers cu join najm_projects p on p.id = cu.project_id
    where p.slug = lower(p_slug) and p.published and cu.pw_hash is not null
      and (lower(cu.email) = l or (length(digits) >= 7 and regexp_replace(coalesce(cu.phone, ''), '[^0-9]', '', 'g') like '%' || right(digits, 9)))
    order by cu.id limit 1;
  if c.id is null then perform pg_sleep(0.3); return '{"error":"wrong"}'::jsonb; end if;
  if c.pw_locked_until is not null and c.pw_locked_until > now() then return '{"error":"locked"}'::jsonb; end if;
  if crypt(coalesce(p_password, ''), c.pw_hash) <> c.pw_hash then
    update najm_site_customers set pw_fails = pw_fails + 1, pw_locked_until = case when pw_fails + 1 >= 5 then now() + interval '15 minutes' else null end where id = c.id;
    return '{"error":"wrong"}'::jsonb;
  end if;
  update najm_site_customers set pw_fails = 0, pw_locked_until = null where id = c.id;
  if c.two_step then return jsonb_build_object('two_step', true, 'phone', c.phone, 'email', c.email); end if;
  update najm_site_customers set last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;

-- The signed-in customer's sign-in settings, and switching the second step on or off.
create or replace function public.najm_site_customer_security(p_secret text, p_slug text, p_id bigint) returns jsonb
language sql security definer set search_path = public as $$
  select case when najm_secret_ok(p_secret) then (select jsonb_build_object('password', cu.pw_hash is not null, 'two_step', cu.two_step, 'google', cu.google_sub is not null)
    from najm_site_customers cu join najm_projects p on p.id = cu.project_id where cu.id = p_id and p.slug = lower(p_slug)) end
$$;
revoke execute on function public.najm_site_customer_security(text, text, bigint) from public;
grant execute on function public.najm_site_customer_security(text, text, bigint) to anon, authenticated;

create or replace function public.najm_site_customer_two_step(p_secret text, p_slug text, p_id bigint, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_site_customers cu set two_step = coalesce(p_on, false) from najm_projects p
    where p.id = cu.project_id and cu.id = p_id and p.slug = lower(p_slug) and (not coalesce(p_on, false) or cu.pw_hash is not null);
  return found;
end $$;
revoke execute on function public.najm_site_customer_two_step(text, text, bigint, boolean) from public;
grant execute on function public.najm_site_customer_two_step(text, text, bigint, boolean) to anon, authenticated;

-- Google: the account Google confirmed (its stable id and a verified email). Links to the customer with that email,
-- or opens a new customer account on this site.
create or replace function public.najm_site_google_login(p_secret text, p_slug text, p_sub text, p_email text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p najm_projects; c najm_site_customers; e text := lower(btrim(coalesce(p_email, '')));
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if coalesce(p_sub, '') !~ '^[0-9]{5,40}$' or e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return '{"error":"bad"}'::jsonb; end if;
  if not najm_site_accounts_enabled(p_slug) then return '{"error":"off"}'::jsonb; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return '{"error":"off"}'::jsonb; end if;
  select * into c from najm_site_customers where project_id = p.id and google_sub = p_sub;
  if c.id is null then
    select * into c from najm_site_customers where project_id = p.id and lower(email) = e;
    if c.id is not null then
      update najm_site_customers set google_sub = p_sub where id = c.id returning * into c;
    else
      insert into najm_site_customers(project_id, email, name, google_sub) values (p.id, e, nullif(left(btrim(coalesce(p_name, '')), 80), ''), p_sub) returning * into c;
    end if;
  end if;
  update najm_site_customers set last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;
revoke execute on function public.najm_site_google_login(text, text, text, text, text) from public;
grant execute on function public.najm_site_google_login(text, text, text, text, text) to anon, authenticated;
