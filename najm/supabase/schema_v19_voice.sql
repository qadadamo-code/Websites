-- v19: voice assistant calls. A daily allowance of talk time per account, enforced on the server.
create table if not exists najm_voice_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  seconds int
);
create index if not exists najm_voice_calls_user on najm_voice_calls (user_id, started_at desc);
alter table najm_voice_calls enable row level security;
create policy najm_voice_calls_own on najm_voice_calls for select using (auth.uid() = user_id);

-- a call that never reported its end counts as its elapsed time, at most p_max.
create function najm_voice_start() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); used int; rid uuid; n int; p_daily int := 900; p_max int := 300;
begin
  if uid is null then return jsonb_build_object('error','auth'); end if;
  select count(*) into n from najm_voice_calls where user_id = uid and started_at > now() - interval '1 minute';
  if n >= 3 then return jsonb_build_object('error','rate'); end if;
  select coalesce(sum(coalesce(seconds, least(p_max, ceil(extract(epoch from now() - started_at))::int))), 0)::int into used
    from najm_voice_calls where user_id = uid and started_at > now() - interval '24 hours';
  if used >= p_daily - 20 then return jsonb_build_object('error','limit','used',used); end if;
  insert into najm_voice_calls (user_id) values (uid) returning id into rid;
  return jsonb_build_object('id', rid, 'max', least(p_max, p_daily - used));
end $$;

create function najm_voice_end(p_id uuid, p_seconds int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('error','auth'); end if;
  update najm_voice_calls
    set seconds = greatest(1, least(greatest(coalesce(p_seconds, 0), 0), ceil(extract(epoch from now() - started_at))::int))
    where id = p_id and user_id = uid and seconds is null;
  return jsonb_build_object('ok', found);
end $$;
