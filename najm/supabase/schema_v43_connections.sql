-- v43 (11 Dec 2026): connections to outside services with the owner's own credentials: Telegram (bot token + chat),
-- Slack (incoming webhook) and Stripe (secret key). Credentials are checked against the service before they are
-- saved, are never readable from the browser (no select policy), and only the server reads them with the cron secret.

create table if not exists public.najm_connections (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  kind text not null check (kind in ('telegram', 'slack', 'stripe')),
  secret jsonb not null,
  info jsonb not null default '{}'::jsonb,
  verified_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (project_id, kind)
);
alter table public.najm_connections enable row level security;

-- What the owner and editors may see: which services are connected and their public details (never the secret).
create or replace function public.najm_connections_list(p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when najm_agent_can(p_project) then coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'info', info, 'verified_at', verified_at)) from najm_connections where project_id = p_project), '[]'::jsonb) end
$$;
revoke all on function public.najm_connections_list(uuid) from public, anon;
grant execute on function public.najm_connections_list(uuid) to authenticated;

-- Saving and removing happen on the server after the credentials were verified there (secret-gated).
create or replace function public.najm_connection_save(p_secret text, p_project uuid, p_kind text, p_value jsonb, p_info jsonb, p_actor uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  insert into najm_connections(project_id, kind, secret, info, verified_at, updated_by) values (p_project, p_kind, p_value, coalesce(p_info, '{}'::jsonb), now(), p_actor)
    on conflict (project_id, kind) do update set secret = excluded.secret, info = excluded.info, verified_at = now(), updated_by = excluded.updated_by;
  return true;
end $$;
revoke all on function public.najm_connection_save(text, uuid, text, jsonb, jsonb, uuid) from public;
grant execute on function public.najm_connection_save(text, uuid, text, jsonb, jsonb, uuid) to anon, authenticated;

create or replace function public.najm_connection_remove(p_project uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not najm_agent_can(p_project) then raise exception 'FORBIDDEN'; end if;
  delete from najm_connections where project_id = p_project and kind = p_kind;
  return found;
end $$;
revoke all on function public.najm_connection_remove(uuid, text) from public, anon;
grant execute on function public.najm_connection_remove(uuid, text) to authenticated;

create or replace function public.najm_connection_secret(p_secret text, p_project uuid, p_kind text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return (select secret from najm_connections where project_id = p_project and kind = p_kind);
end $$;
revoke all on function public.najm_connection_secret(text, uuid, text) from public;
grant execute on function public.najm_connection_secret(text, uuid, text) to anon, authenticated;

-- A handed-over project must not keep the agency's own credentials.
create or replace function public.najm_connections_on_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner is distinct from old.owner then delete from najm_connections where project_id = new.id; end if;
  return new;
end $$;
drop trigger if exists najm_connections_on_owner on public.najm_projects;
create trigger najm_connections_on_owner after update of owner on public.najm_projects for each row execute function public.najm_connections_on_owner();
