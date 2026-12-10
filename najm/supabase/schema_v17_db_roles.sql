-- v17: member PINs with server-enforced private data for systems (najm.db).
-- Collections named my_*  : each member sees and changes only their own rows; the owner PIN sees all.
-- Collections named shared_*: members may read, only the owner PIN writes.
-- Every other collection : owner PIN only.
create or replace function public.najm_db(p_slug text, p_pin text, p_op text, p_collection text, p_id bigint default null, p_data jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p najm_projects; r jsonb; fails int; mem najm_db_members; adm boolean := false; me text; priv boolean; shared boolean; tgt text; d jsonb; lab text; npin text;
begin
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null or p.system_pin_hash is null then return '{"error":"unauthorized"}'::jsonb; end if;
  select count(*) into fails from najm_pin_fails where project_id = p.id and at > now() - interval '15 minutes';
  if fails >= 10 then return '{"error":"locked"}'::jsonb; end if;
  if crypt(coalesce(p_pin,''), p.system_pin_hash) = p.system_pin_hash then
    adm := true;
  else
    select * into mem from najm_db_members m where m.project_id = p.id and crypt(coalesce(p_pin,''), m.pin_hash) = m.pin_hash limit 1;
    if mem.id is null then
      insert into najm_pin_fails(project_id) values (p.id);
      delete from najm_pin_fails where at < now() - interval '2 days';
      return '{"error":"unauthorized"}'::jsonb;
    end if;
    me := mem.id::text;
  end if;
  if p_op in ('check','whoami') then
    return jsonb_build_object('ok', true, 'role', case when adm then 'admin' else 'member' end,
      'member', case when adm then null else jsonb_build_object('id', mem.id, 'label', mem.label) end);
  end if;

  -- member accounts: owner PIN only
  if p_op in ('members','member_set','member_remove') then
    if not adm then return '{"error":"forbidden"}'::jsonb; end if;
    if p_op = 'members' then
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label, 'created_at', created_at) order by id), '[]'::jsonb) into r from najm_db_members where project_id = p.id;
      return r;
    elsif p_op = 'member_remove' then
      delete from najm_db_members where id = p_id and project_id = p.id;
      return '{"ok":true}'::jsonb;
    else
      lab := left(btrim(coalesce(p_data->>'label','')), 60); npin := coalesce(p_data->>'pin','');
      if p_id is null then
        if lab = '' or length(npin) < 4 or length(npin) > 12 then return '{"error":"bad_member"}'::jsonb; end if;
        if (select count(*) from najm_db_members where project_id = p.id) >= 50 then return '{"error":"too_many"}'::jsonb; end if;
      end if;
      if npin <> '' then
        if length(npin) < 4 or length(npin) > 12 then return '{"error":"bad_member"}'::jsonb; end if;
        if crypt(npin, p.system_pin_hash) = p.system_pin_hash
           or exists (select 1 from najm_db_members m where m.project_id = p.id and m.id is distinct from p_id and crypt(npin, m.pin_hash) = m.pin_hash) then
          return '{"error":"pin_used"}'::jsonb;
        end if;
      end if;
      if p_id is null then
        insert into najm_db_members(project_id, label, pin_hash) values (p.id, lab, crypt(npin, gen_salt('bf'))) returning jsonb_build_object('id', id, 'label', label) into r;
      else
        update najm_db_members set label = case when lab <> '' then lab else label end,
          pin_hash = case when npin <> '' then crypt(npin, gen_salt('bf')) else pin_hash end
          where id = p_id and project_id = p.id returning jsonb_build_object('id', id, 'label', label) into r;
      end if;
      return coalesce(r, '{"error":"not_found"}'::jsonb);
    end if;
  end if;

  if p_collection !~ '^[a-z0-9_]{1,40}$' then raise exception 'bad collection'; end if;
  if p_data is not null and pg_column_size(p_data) > 20000 then raise exception 'too large'; end if;
  priv := left(p_collection, 3) = 'my_';
  shared := left(p_collection, 7) = 'shared_';
  if not adm then
    if not priv and not shared then return '{"error":"forbidden"}'::jsonb; end if;
    if shared and p_op <> 'list' then return '{"error":"forbidden"}'::jsonb; end if;
  end if;
  d := coalesce(p_data, '{}'::jsonb) - '_member';

  if p_op = 'list' then
    tgt := case when adm then nullif(p_data->>'_member', '') else me end;
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data,'created_at',created_at,'member',scope) order by id desc),'[]'::jsonb) into r
      from (select * from najm_records where project_id = p.id and collection = p_collection
              and (not priv or tgt is null or scope = tgt) and (adm or not priv or scope = me)
            order by id desc limit 1000) x;
    return r;
  elsif p_op = 'add' then
    tgt := case when not priv then null when adm then nullif(p_data->>'_member', '') else me end;
    insert into najm_records(project_id, collection, data, scope) values (p.id, p_collection, d, tgt)
      returning jsonb_build_object('id',id,'data',data,'created_at',created_at,'member',scope) into r;
    return r;
  elsif p_op = 'update' then
    update najm_records set data = d, updated_at = now()
      where id = p_id and project_id = p.id and collection = p_collection and (adm or scope = me)
      returning jsonb_build_object('id',id,'data',data,'created_at',created_at,'member',scope) into r;
    if r is null and not adm then return '{"error":"forbidden"}'::jsonb; end if;
    return r;
  elsif p_op = 'remove' then
    delete from najm_records where id = p_id and project_id = p.id and collection = p_collection and (adm or scope = me);
    return '{"ok":true}'::jsonb;
  end if;
  raise exception 'bad op';
end $$;
