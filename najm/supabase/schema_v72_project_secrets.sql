-- NAJM v72 (12 Dec 2026): project secrets. The owner keeps API keys for outside services under a name; the value
-- lives encrypted in Supabase Vault and is never sent back to any browser. The published site can call that service
-- through Najm (najm.call), which adds the key on the server, only to the address the owner set and only with the
-- methods the owner allowed.

create table if not exists public.najm_secrets (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  name text not null check (name ~ '^[A-Z][A-Z0-9_]{1,39}$'),
  vault uuid not null,
  hint text not null default '',
  base_url text not null check (base_url ~ '^https://[a-z0-9.-]+(:[0-9]{2,5})?(/[A-Za-z0-9._~%/-]*)?$' and length(base_url) <= 300),
  auth text not null default 'bearer' check (auth in ('bearer', 'header', 'query')),
  param text not null default '' check (param ~ '^[A-Za-z0-9_-]{0,60}$'),
  methods text[] not null default array['GET'] check (methods <@ array['GET','POST','PUT','PATCH','DELETE'] and cardinality(methods) between 1 and 5),
  site_calls boolean not null default false,
  calls integer not null default 0,
  last_used timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (project_id, name)
);
alter table public.najm_secrets enable row level security;
-- no policies: only the functions below touch the table.

-- What the owner and editors see: names and settings, the last 4 characters at most, never the value.
create or replace function public.najm_secrets_list(p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when najm_agent_can(p_project) then coalesce((select jsonb_agg(jsonb_build_object(
    'name', name, 'hint', hint, 'base_url', base_url, 'auth', auth, 'param', param, 'methods', methods,
    'site_calls', site_calls, 'calls', calls, 'last_used', last_used, 'updated_at', updated_at) order by name)
    from najm_secrets where project_id = p_project), '[]'::jsonb) end
$$;
revoke all on function public.najm_secrets_list(uuid) from public, anon;
grant execute on function public.najm_secrets_list(uuid) to authenticated;

-- Saving happens on the server (secret-gated) after it checked the caller may edit the project.
-- A null value keeps the stored one, so the owner can change the settings without typing the key again.
create or replace function public.najm_secret_save(p_secret text, p_project uuid, p_name text, p_value text, p_base text,
  p_auth text, p_param text, p_methods text[], p_site boolean, p_actor uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare old_v uuid; v uuid; n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select vault into old_v from najm_secrets where project_id = p_project and name = p_name;
  if old_v is null then
    if p_value is null or length(p_value) < 4 then raise exception 'NAJM_INVALID:value'; end if;
    select count(*) into n from najm_secrets where project_id = p_project;
    if n >= 20 then raise exception 'NAJM_LIMIT'; end if;
  end if;
  if p_value is not null and length(p_value) > 4000 then raise exception 'NAJM_INVALID:value'; end if;
  v := najm_vault_put(old_v, p_value, 'najm secret ' || p_name);
  insert into najm_secrets(project_id, name, vault, hint, base_url, auth, param, methods, site_calls, updated_by)
    values (p_project, p_name, v, case when p_value is null then '' else right(p_value, 4) end, p_base, p_auth, coalesce(p_param, ''), p_methods, coalesce(p_site, false), p_actor)
    on conflict (project_id, name) do update set
      hint = case when p_value is null then najm_secrets.hint else excluded.hint end,
      base_url = excluded.base_url, auth = excluded.auth, param = excluded.param, methods = excluded.methods,
      site_calls = excluded.site_calls, updated_at = now(), updated_by = excluded.updated_by;
  return true;
end $$;
revoke all on function public.najm_secret_save(text, uuid, text, text, text, text, text, text[], boolean, uuid) from public;
grant execute on function public.najm_secret_save(text, uuid, text, text, text, text, text, text[], boolean, uuid) to anon, authenticated;

create or replace function public.najm_secret_remove(p_project uuid, p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_agent_can(p_project) then raise exception 'forbidden'; end if;
  delete from najm_secrets where project_id = p_project and name = p_name;
  return found;
end $$;
revoke all on function public.najm_secret_remove(uuid, text) from public, anon;
grant execute on function public.najm_secret_remove(uuid, text) to authenticated;

-- For the server only: the value and its settings, by project (Najm's own server code) or by a published site's
-- address (the site call). By address it answers only for secrets the owner opened to site calls.
create or replace function public.najm_secret_use(p_secret text, p_project uuid, p_slug text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid; r najm_secrets;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_project is not null then pid := p_project;
  else select id into pid from najm_projects where slug = p_slug and published and archived_at is null limit 1; end if;
  if pid is null then return null; end if;
  select * into r from najm_secrets where project_id = pid and name = p_name;
  if r.vault is null or (p_project is null and not r.site_calls) then return null; end if;
  update najm_secrets set calls = calls + 1, last_used = now() where project_id = pid and name = p_name;
  return jsonb_build_object('value', najm_vault_get(r.vault), 'base_url', r.base_url, 'auth', r.auth, 'param', r.param, 'methods', to_jsonb(r.methods), 'project', pid);
end $$;
revoke all on function public.najm_secret_use(text, uuid, text, text) from public;
grant execute on function public.najm_secret_use(text, uuid, text, text) to anon, authenticated;

create or replace function public.najm_secrets_vault_drop() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' or new.vault is distinct from old.vault then perform najm_vault_drop(old.vault); end if;
  return null;
end $$;
revoke all on function public.najm_secrets_vault_drop() from public, anon, authenticated;
drop trigger if exists najm_secrets_vault_drop on public.najm_secrets;
create trigger najm_secrets_vault_drop after delete or update of vault on public.najm_secrets
  for each row execute function public.najm_secrets_vault_drop();
