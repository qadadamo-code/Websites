-- v65: live build progress kept on the server, so a page that reconnects mid-build shows the plan and code again.
create table if not exists najm_build_live (
  project_id uuid primary key references najm_projects(id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now()
);
alter table najm_build_live enable row level security;
revoke all on najm_build_live from anon, authenticated;

create or replace function najm_live_put(p_secret text, p_project uuid, p_text text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'FORBIDDEN'; end if;
  if coalesce(p_text, '') = '' then delete from najm_build_live where project_id = p_project; return; end if;
  insert into najm_build_live (project_id, body, updated_at) values (p_project, left(p_text, 400000), now())
  on conflict (project_id) do update set body = excluded.body, updated_at = now();
end $$;
revoke all on function najm_live_put(text, uuid, text) from public;
grant execute on function najm_live_put(text, uuid, text) to anon, authenticated;

-- Only the owner, an editor of the project or an admin reads it, and only while the build is still running.
create or replace function najm_live_get(p_project uuid)
returns text language sql stable security definer set search_path = public as $$
  select l.body from najm_build_live l join najm_projects p on p.id = l.project_id
  where l.project_id = p_project and p.building_since is not null
    and l.updated_at > now() - interval '10 minutes'
    and (p.owner = auth.uid() or najm_is_admin() or najm_member_role(p_project) = 'editor')
$$;
revoke all on function najm_live_get(uuid) from public;
grant execute on function najm_live_get(uuid) to authenticated;
