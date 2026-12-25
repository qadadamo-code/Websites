-- v33 (11 Dec 2026): custom roles for system members, and password sign-in for site customer accounts.
-- 1) najm_db_members.perms {collection: 'read'|'write'}: the system owner can give a member read or write access to
--    ordinary collections (besides my_* and shared_*). Enforced inside najm_db, patched from the live definition.
-- 2) Site customers who verified once with a code can set a password and later sign in with email or phone + password
--    (bcrypt via pgcrypto, 5 wrong tries lock that account for 15 minutes).

alter table public.najm_db_members add column if not exists perms jsonb not null default '{}'::jsonb;

create or replace function public.najm_clean_perms(p jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce((select jsonb_object_agg(key, value) from (select key, value from jsonb_each_text(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end)
    where key ~ '^[a-z0-9_]{1,40}$' and value in ('read', 'write') limit 60) x), '{}'::jsonb)
$$;

do $$
declare d text;
begin
  select pg_get_functiondef('public.najm_db(text,text,text,text,bigint,jsonb)'::regprocedure) into d;
  if position('mem.perms' in d) > 0 then return; end if;
  if position('declare p najm_projects;' in d) = 0
    or position($q$    if not priv and not shared then return '{"error":"forbidden"}'::jsonb; end if;$q$ in d) = 0
    or position($q$    if shared and p_op <> 'list' then return '{"error":"forbidden"}'::jsonb; end if;$q$ in d) = 0
    or position('and collection = p_collection and (adm or scope = me)' in d) = 0
    or position($q$jsonb_build_object('id', id, 'label', label, 'created_at', created_at)$q$ in d) = 0
    or position($q$insert into najm_db_members(project_id, label, pin_hash) values (p.id, lab, crypt(npin, gen_salt('bf')))$q$ in d) = 0
    or position($q$update najm_db_members set label = case when lab <> '' then lab else label end,$q$ in d) = 0
    or position($q$jsonb_build_object('id', mem.id, 'label', mem.label)$q$ in d) = 0 then
    raise exception 'najm_db shape changed';
  end if;
  d := replace(d, 'declare p najm_projects;', 'declare perm text := ''''; p najm_projects;');
  d := replace(d, $q$    if not priv and not shared then return '{"error":"forbidden"}'::jsonb; end if;$q$,
    $q$    perm := coalesce(mem.perms->>p_collection, '');
    if not priv and not shared and perm not in ('read', 'write') then return '{"error":"forbidden"}'::jsonb; end if;
    if not priv and not shared and perm = 'read' and p_op <> 'list' then return '{"error":"forbidden"}'::jsonb; end if;$q$);
  d := replace(d, $q$    if shared and p_op <> 'list' then return '{"error":"forbidden"}'::jsonb; end if;$q$,
    $q$    if shared and p_op <> 'list' and perm <> 'write' then return '{"error":"forbidden"}'::jsonb; end if;$q$);
  d := replace(d, 'and collection = p_collection and (adm or scope = me)', 'and collection = p_collection and (adm or scope = me or (not priv and perm = ''write''))');
  d := replace(d, $q$jsonb_build_object('id', id, 'label', label, 'created_at', created_at)$q$, $q$jsonb_build_object('id', id, 'label', label, 'perms', perms, 'created_at', created_at)$q$);
  d := replace(d, $q$insert into najm_db_members(project_id, label, pin_hash) values (p.id, lab, crypt(npin, gen_salt('bf')))$q$,
    $q$insert into najm_db_members(project_id, label, pin_hash, perms) values (p.id, lab, crypt(npin, gen_salt('bf')), najm_clean_perms(p_data->'perms'))$q$);
  d := replace(d, $q$update najm_db_members set label = case when lab <> '' then lab else label end,$q$,
    $q$update najm_db_members set label = case when lab <> '' then lab else label end, perms = case when p_data ? 'perms' then najm_clean_perms(p_data->'perms') else perms end,$q$);
  d := replace(d, $q$jsonb_build_object('id', mem.id, 'label', mem.label)$q$, $q$jsonb_build_object('id', mem.id, 'label', mem.label, 'perms', mem.perms)$q$);
  execute d;
end $$;

-- Passwords for site customers
alter table public.najm_site_customers add column if not exists pw_hash text, add column if not exists pw_fails int not null default 0, add column if not exists pw_locked_until timestamptz;

create or replace function public.najm_site_customer_set_password(p_secret text, p_slug text, p_id bigint, p_password text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 200 then return false; end if;
  update najm_site_customers cu set pw_hash = crypt(p_password, gen_salt('bf')), pw_fails = 0, pw_locked_until = null
    from najm_projects p where p.id = cu.project_id and cu.id = p_id and p.slug = lower(p_slug) and p.published;
  return found;
end $$;
revoke execute on function public.najm_site_customer_set_password(text, text, bigint, text) from public;
grant execute on function public.najm_site_customer_set_password(text, text, bigint, text) to anon, authenticated;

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
  -- the same answer for an unknown login and a wrong password
  if c.id is null then perform pg_sleep(0.3); return '{"error":"wrong"}'::jsonb; end if;
  if c.pw_locked_until is not null and c.pw_locked_until > now() then return '{"error":"locked"}'::jsonb; end if;
  if crypt(coalesce(p_password, ''), c.pw_hash) <> c.pw_hash then
    update najm_site_customers set pw_fails = pw_fails + 1, pw_locked_until = case when pw_fails + 1 >= 5 then now() + interval '15 minutes' else null end where id = c.id;
    return '{"error":"wrong"}'::jsonb;
  end if;
  update najm_site_customers set pw_fails = 0, pw_locked_until = null, last_seen_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'customer', jsonb_build_object('id', c.id, 'phone', c.phone, 'email', c.email, 'name', c.name));
end $$;
revoke execute on function public.najm_site_password_login(text, text, text, text) from public;
grant execute on function public.najm_site_password_login(text, text, text, text) to anon, authenticated;

create or replace function public.najm_site_customer_has_password(p_secret text, p_slug text, p_id bigint) returns boolean
language sql security definer set search_path = public as $$
  select najm_secret_ok(p_secret) and exists (select 1 from najm_site_customers cu join najm_projects p on p.id = cu.project_id where cu.id = p_id and p.slug = lower(p_slug) and cu.pw_hash is not null)
$$;
revoke execute on function public.najm_site_customer_has_password(text, text, bigint) from public;
grant execute on function public.najm_site_customer_has_password(text, text, bigint) to anon, authenticated;
