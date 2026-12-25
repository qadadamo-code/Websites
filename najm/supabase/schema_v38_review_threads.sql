-- v38 (11 Dec 2026): design comments and approvals on the private review link. A reviewer can pin a comment to a
-- spot on the page, approve the design or ask for changes; the owner replies and gets a notification. Everyone who
-- holds the link sees the comments and the replies.

alter table public.najm_review_notes add column if not exists kind text not null default 'note';
alter table public.najm_review_notes add column if not exists anchor text;
alter table public.najm_review_notes add column if not exists x numeric;
alter table public.najm_review_notes add column if not exists y numeric;
alter table public.najm_review_notes add column if not exists reply text;
alter table public.najm_review_notes add column if not exists replied_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'najm_review_notes_kind') then
    alter table public.najm_review_notes add constraint najm_review_notes_kind check (kind in ('note', 'approve', 'changes'));
  end if;
end $$;

drop function if exists public.najm_review_note(text, text, text);
create or replace function public.najm_review_note(p_token text, p_name text, p_body text, p_kind text default 'note', p_anchor text default null, p_x numeric default null, p_y numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_project uuid; v_owner uuid; v_pname text; v_body text := btrim(coalesce(p_body, '')); v_kind text := coalesce(p_kind, 'note'); v_name text := left(btrim(coalesce(p_name, '')), 60);
begin
  select l.project_id, p.owner, p.name into v_project, v_owner, v_pname from najm_review_links l join najm_projects p on p.id = l.project_id
    where l.token = p_token and length(p_token) = 64 and l.expires_at > now();
  if v_project is null then return jsonb_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  if v_kind not in ('note', 'approve', 'changes') then return jsonb_build_object('ok', false, 'error', 'KIND'); end if;
  if v_kind = 'approve' and v_body = '' then v_body := 'وافق على التصميم'; end if;
  if length(v_body) < 2 or length(v_body) > 1000 then return jsonb_build_object('ok', false, 'error', 'LENGTH'); end if;
  if (select count(*) from najm_review_notes where project_id = v_project and created_at > now() - interval '1 day') >= 40 then return jsonb_build_object('ok', false, 'error', 'LIMIT'); end if;
  insert into najm_review_notes(project_id, name, body, kind, anchor, x, y) values (v_project, v_name, v_body, v_kind, nullif(left(btrim(coalesce(p_anchor, '')), 160), ''),
    case when p_x between 0 and 100 then round(p_x, 2) end, case when p_y between 0 and 100 then round(p_y, 3) end);
  -- a decision always reaches the owner; plain comments at most once every 15 minutes per project
  if v_kind <> 'note' or not exists (select 1 from najm_notifications where user_id = v_owner and kind = 'review' and link = '/build/' || v_project and created_at > now() - interval '15 minutes') then
    perform najm_notify(v_owner, 'review',
      left(case v_kind when 'approve' then 'تمت الموافقة على تصميم ' when 'changes' then 'طُلبت تعديلات على تصميم ' else 'ملاحظة جديدة على تصميم ' end || coalesce(v_pname, ''), 120),
      left(coalesce(nullif(v_name, ''), 'مراجع') || ': ' || v_body, 200), '/build/' || v_project);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.najm_review_note(text, text, text, text, text, numeric, numeric) from public;
grant execute on function public.najm_review_note(text, text, text, text, text, numeric, numeric) to anon, authenticated;

-- Anyone holding a valid link reads the comments, the owner's replies and the latest decision.
create or replace function public.najm_review_thread(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  with l as (select project_id from najm_review_links where token = p_token and length(p_token) = 64 and expires_at > now())
  select case when not exists (select 1 from l) then null else jsonb_build_object(
    'decision', (select jsonb_build_object('kind', kind, 'name', name, 'at', created_at) from najm_review_notes where project_id = (select project_id from l) and kind <> 'note' order by id desc limit 1),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'body', body, 'kind', kind, 'anchor', anchor, 'x', x, 'y', y, 'reply', reply, 'done', done, 'at', created_at) order by id)
      from (select * from najm_review_notes where project_id = (select project_id from l) order by id desc limit 60) n), '[]'::jsonb)) end
$$;
revoke all on function public.najm_review_thread(text) from public;
grant execute on function public.najm_review_thread(text) to anon, authenticated;

-- The owner replies to a comment (an empty reply removes it).
create or replace function public.najm_review_reply(p_id bigint, p_reply text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update najm_review_notes n set reply = nullif(left(btrim(coalesce(p_reply, '')), 1000), ''), replied_at = now()
  where n.id = p_id and exists (select 1 from najm_projects p where p.id = n.project_id and p.owner = auth.uid());
  return found;
end $$;
revoke all on function public.najm_review_reply(bigint, text) from public, anon;
grant execute on function public.najm_review_reply(bigint, text) to authenticated;
