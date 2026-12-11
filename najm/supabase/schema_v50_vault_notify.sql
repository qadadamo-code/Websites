-- v50: keep integration and payment secrets encrypted in Supabase Vault,
-- and tell the builder when a long build finishes (in-app + phone push).

-- ── Vault helpers (internal only) ─────────────────────────────────────
create or replace function public.najm_vault_put(p_old uuid, p_value text, p_label text) returns uuid
language plpgsql security definer set search_path = public, vault as $$
declare v uuid;
begin
  if p_value is null then return p_old; end if;
  if p_old is not null and exists (select 1 from vault.secrets where id = p_old) then
    perform vault.update_secret(p_old, p_value);
    return p_old;
  end if;
  select vault.create_secret(p_value, null, coalesce(p_label, 'najm')) into v;
  return v;
end $$;

create or replace function public.najm_vault_get(p_id uuid) returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where id = p_id
$$;

create or replace function public.najm_vault_drop(p_id uuid) returns void
language sql security definer set search_path = public, vault as $$
  delete from vault.secrets where id = p_id
$$;

-- 'vault:<uuid>' refs in text columns
create or replace function public.najm_vault_ref(p text) returns uuid
language sql immutable set search_path = public as $$
  select case when p like 'vault:%' then substr(p, 7)::uuid end
$$;

create or replace function public.najm_vault_reveal(p text) returns text
language sql stable security definer set search_path = public as $$
  select case when p like 'vault:%' then najm_vault_get(substr(p, 7)::uuid) else p end
$$;

revoke all on function public.najm_vault_put(uuid, text, text) from public, anon, authenticated;
revoke all on function public.najm_vault_get(uuid) from public, anon, authenticated;
revoke all on function public.najm_vault_drop(uuid) from public, anon, authenticated;
revoke all on function public.najm_vault_ref(text) from public, anon, authenticated;
revoke all on function public.najm_vault_reveal(text) from public, anon, authenticated;

-- ── Integrations (najm_connections.secret holds {"vault": "<uuid>"}) ──
create or replace function public.najm_connection_save(p_secret text, p_project uuid, p_kind text, p_value jsonb, p_info jsonb, p_actor uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare old_id uuid; v uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select nullif(secret ->> 'vault', '')::uuid into old_id from najm_connections where project_id = p_project and kind = p_kind;
  v := najm_vault_put(old_id, p_value::text, 'najm connection ' || p_kind);
  insert into najm_connections(project_id, kind, secret, info, verified_at, updated_by)
    values (p_project, p_kind, jsonb_build_object('vault', v::text), coalesce(p_info, '{}'::jsonb), now(), p_actor)
    on conflict (project_id, kind) do update set secret = excluded.secret, info = excluded.info, verified_at = now(), updated_by = excluded.updated_by;
  return true;
end $$;

create or replace function public.najm_connection_secret(p_secret text, p_project uuid, p_kind text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select secret into s from najm_connections where project_id = p_project and kind = p_kind;
  if s ? 'vault' then return najm_vault_get((s ->> 'vault')::uuid)::jsonb; end if;
  return s;
end $$;

create or replace function public.najm_connections_vault_drop() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.secret ? 'vault' and (tg_op = 'DELETE' or new.secret ->> 'vault' is distinct from old.secret ->> 'vault') then
    perform najm_vault_drop((old.secret ->> 'vault')::uuid);
  end if;
  return null;
end $$;
revoke all on function public.najm_connections_vault_drop() from public, anon, authenticated;
drop trigger if exists najm_connections_vault_drop on public.najm_connections;
create trigger najm_connections_vault_drop after delete or update of secret on public.najm_connections
  for each row execute function public.najm_connections_vault_drop();

-- move any plain rows into the vault
do $m$
declare r record; v uuid;
begin
  for r in select project_id, kind, secret from najm_connections where not (secret ? 'vault') loop
    v := najm_vault_put(null, r.secret::text, 'najm connection ' || r.kind);
    update najm_connections set secret = jsonb_build_object('vault', v::text) where project_id = r.project_id and kind = r.kind;
  end loop;
end $m$;

-- ── Payment keys (secret_key / hmac_secret hold 'vault:<uuid>') ───────
alter table public.najm_pay_keys add column if not exists secret_hint text;

create or replace function public.najm_pay_keys_save(p_project uuid, p_public text, p_secret text, p_hmac text, p_integrations integer[], p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); k najm_pay_keys; s text := nullif(trim(p_secret), ''); h text := nullif(trim(p_hmac), '');
  sref text; href text;
begin
  if uid is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  if coalesce(array_length(p_integrations, 1), 0) > 8 then raise exception 'too many'; end if;
  select * into k from najm_pay_keys where project_id = p_project;
  sref := k.secret_key; href := k.hmac_secret;
  if s is not null then sref := 'vault:' || najm_vault_put(najm_vault_ref(k.secret_key), s, 'najm pay secret')::text; end if;
  if h is not null then href := 'vault:' || najm_vault_put(najm_vault_ref(k.hmac_secret), h, 'najm pay hmac')::text; end if;
  insert into najm_pay_keys(project_id, owner, public_key, secret_key, hmac_secret, secret_hint, integration_ids, enabled, updated_at)
  values (p_project, uid, nullif(trim(p_public), ''), sref, href, case when s is not null then right(s, 4) end, coalesce(p_integrations, '{}'), coalesce(p_enabled, false), now())
  on conflict (project_id) do update set
    public_key = coalesce(nullif(trim(p_public), ''), najm_pay_keys.public_key),
    secret_key = excluded.secret_key,
    hmac_secret = excluded.hmac_secret,
    secret_hint = coalesce(excluded.secret_hint, najm_pay_keys.secret_hint),
    integration_ids = coalesce(p_integrations, najm_pay_keys.integration_ids),
    enabled = coalesce(p_enabled, false), updated_at = now();
  return najm_pay_keys_status(p_project);
end $$;

create or replace function public.najm_pay_keys_status(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k najm_pay_keys;
begin
  if auth.uid() is null or not najm_owns(p_project) then raise exception 'forbidden'; end if;
  select * into k from najm_pay_keys where project_id = p_project;
  return jsonb_build_object('enabled', coalesce(k.enabled, false), 'public_key', k.public_key,
    'integration_ids', coalesce(to_jsonb(k.integration_ids), '[]'::jsonb),
    'secret_hint', case when k.secret_key is null then null
      when k.secret_hint is not null then '…' || k.secret_hint
      when k.secret_key like 'vault:%' then '…' else '…' || right(k.secret_key, 4) end,
    'has_hmac', k.hmac_secret is not null, 'updated_at', k.updated_at);
end $$;

create or replace function public.najm_pay_site(p_secret text, p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p najm_projects; k najm_pay_keys;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if not najm_pay_enabled(p_slug) then return null; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published;
  select * into k from najm_pay_keys where project_id = p.id;
  return jsonb_build_object('project_id', p.id, 'name', p.name, 'html', p.html, 'public_key', k.public_key,
    'secret_key', najm_vault_reveal(k.secret_key), 'integration_ids', to_jsonb(k.integration_ids));
end $$;

create or replace function public.najm_pay_hmac(p_secret text, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o najm_pay_orders; k najm_pay_keys; s text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into o from najm_pay_orders where ref = p_ref;
  if o.id is null then return null; end if;
  select * into k from najm_pay_keys where project_id = o.project_id;
  select slug into s from najm_projects where id = o.project_id;
  return jsonb_build_object('hmac', najm_vault_reveal(k.hmac_secret), 'total', o.total, 'status', o.status, 'slug', s);
end $$;

create or replace function public.najm_pay_keys_vault_drop() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if najm_vault_ref(old.secret_key) is not null and (tg_op = 'DELETE' or new.secret_key is distinct from old.secret_key) then
    perform najm_vault_drop(najm_vault_ref(old.secret_key)); end if;
  if najm_vault_ref(old.hmac_secret) is not null and (tg_op = 'DELETE' or new.hmac_secret is distinct from old.hmac_secret) then
    perform najm_vault_drop(najm_vault_ref(old.hmac_secret)); end if;
  return null;
end $$;
revoke all on function public.najm_pay_keys_vault_drop() from public, anon, authenticated;
drop trigger if exists najm_pay_keys_vault_drop on public.najm_pay_keys;
create trigger najm_pay_keys_vault_drop after delete or update of secret_key, hmac_secret on public.najm_pay_keys
  for each row execute function public.najm_pay_keys_vault_drop();

do $m$
declare r record;
begin
  for r in select * from najm_pay_keys where (secret_key is not null and secret_key not like 'vault:%') or (hmac_secret is not null and hmac_secret not like 'vault:%') loop
    update najm_pay_keys set
      secret_hint = coalesce(secret_hint, case when r.secret_key is not null and r.secret_key not like 'vault:%' then right(r.secret_key, 4) end),
      secret_key = case when r.secret_key is not null and r.secret_key not like 'vault:%' then 'vault:' || najm_vault_put(null, r.secret_key, 'najm pay secret')::text else r.secret_key end,
      hmac_secret = case when r.hmac_secret is not null and r.hmac_secret not like 'vault:%' then 'vault:' || najm_vault_put(null, r.hmac_secret, 'najm pay hmac')::text else r.hmac_secret end
    where project_id = r.project_id;
  end loop;
end $m$;

-- ── Long build finished: notify the person who asked ──────────────────
create or replace function public.najm_build_done(p_secret text, p_user uuid, p_project uuid, p_title text, p_body text) returns boolean
language plpgsql security definer set search_path = public as $$
declare mail text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select lower(email) into mail from auth.users where id = p_user;
  if not exists (select 1 from najm_projects where id = p_project and owner = p_user)
     and not exists (select 1 from najm_members where project_id = p_project and email = mail and coalesce(mail, '') <> '') then
    return false;
  end if;
  insert into najm_notifications(user_id, kind, title, body, link)
    values (p_user, 'build', left(coalesce(nullif(trim(p_title), ''), 'Najm'), 120), left(p_body, 300), '/build/' || p_project::text);
  return true;
end $$;
revoke all on function public.najm_build_done(text, uuid, uuid, text, text) from public;
grant execute on function public.najm_build_done(text, uuid, uuid, text, text) to anon, authenticated;
