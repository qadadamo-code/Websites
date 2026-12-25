-- v42 (11 Dec 2026): push notifications for the Najm phone app (najm-mobile/). The app registers its Expo push token
-- through the signed-in web page it shows; every in-app notification is then also pushed to the user's phones through
-- Expo's push service. With no registered phone nothing is sent, so this changes nothing until the app is released.

create table if not exists public.najm_push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null default 'unknown' check (platform in ('ios', 'android', 'unknown')),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists najm_push_tokens_user on public.najm_push_tokens(user_id);
alter table public.najm_push_tokens enable row level security;
drop policy if exists najm_push_tokens_own on public.najm_push_tokens;
create policy najm_push_tokens_own on public.najm_push_tokens for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.najm_push_register(p_token text, p_platform text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  if p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$' then raise exception 'BAD_TOKEN'; end if;
  insert into najm_push_tokens(token, user_id, platform) values (p_token, auth.uid(), case when p_platform in ('ios', 'android') then p_platform else 'unknown' end)
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen = now();
  -- at most 10 phones per account: forget the oldest
  delete from najm_push_tokens where user_id = auth.uid() and token not in (select token from najm_push_tokens where user_id = auth.uid() order by last_seen desc limit 10);
  return true;
end $$;
revoke all on function public.najm_push_register(text, text) from public, anon;
grant execute on function public.najm_push_register(text, text) to authenticated;

create or replace function public.najm_push_unregister(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from najm_push_tokens where token = p_token and user_id = auth.uid();
  return found;
end $$;
revoke all on function public.najm_push_unregister(text) from public, anon;
grant execute on function public.najm_push_unregister(text) to authenticated;

-- Each new notification is also sent to the user's phones. A failure here never blocks the notification itself.
create or replace function public.najm_push_on_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', left(coalesce(new.title, 'نجم'), 120), 'body', left(coalesce(new.body, ''), 240), 'sound', 'default',
      'data', jsonb_build_object('link', coalesce(new.link, '/dashboard'))))
    into msgs from (select token from najm_push_tokens where user_id = new.user_id order by last_seen desc limit 5) t;
  if msgs is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs, headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb, timeout_milliseconds := 5000);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists najm_push_on_notify on public.najm_notifications;
create trigger najm_push_on_notify after insert on public.najm_notifications for each row execute function public.najm_push_on_notify();
