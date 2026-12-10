-- v18: WhatsApp activation and sign-in codes. All access through secret-guarded functions (server only).
create table if not exists najm_phone (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text not null unique,
  verified_at timestamptz not null default now()
);
alter table najm_phone enable row level security;
create policy najm_phone_own on najm_phone for select using (auth.uid() = user_id);

create table if not exists najm_wa_otp (
  id uuid primary key default gen_random_uuid(),
  token text unique,
  code_hash text,
  phone text,
  user_id uuid,
  purpose text not null check (purpose in ('verify','login')),
  status text not null default 'pending' check (status in ('pending','confirm','verified','used','denied')),
  attempts int not null default 0,
  ip text, ua text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table najm_wa_otp enable row level security;
create index if not exists najm_wa_otp_phone on najm_wa_otp (phone, created_at desc);
create index if not exists najm_wa_otp_ip on najm_wa_otp (ip, created_at desc);

create function najm_otp_start(p_secret text, p_user uuid, p_phone text, p_purpose text, p_code_hash text, p_token text, p_ip text, p_ua text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare rid uuid; n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_purpose not in ('verify','login') then return jsonb_build_object('error','bad'); end if;
  if p_purpose = 'verify' and p_user is null then return jsonb_build_object('error','auth'); end if;
  if p_phone is not null then
    select count(*) into n from najm_wa_otp where phone = p_phone and created_at > now() - interval '45 seconds';
    if n > 0 then return jsonb_build_object('error','wait'); end if;
    select count(*) into n from najm_wa_otp where phone = p_phone and created_at > now() - interval '1 hour';
    if n >= 5 then return jsonb_build_object('error','rate'); end if;
    if p_purpose = 'verify' and exists (select 1 from najm_phone where phone = p_phone and user_id <> p_user) then
      return jsonb_build_object('error','phone_used');
    end if;
  end if;
  select count(*) into n from najm_wa_otp where ip = p_ip and created_at > now() - interval '1 hour';
  if n >= 12 then return jsonb_build_object('error','rate'); end if;
  insert into najm_wa_otp (token, code_hash, phone, user_id, purpose, ip, ua)
    values (p_token, p_code_hash, p_phone, p_user, p_purpose, p_ip, left(p_ua, 200)) returning id into rid;
  return jsonb_build_object('id', rid);
end $$;

-- finish: turns a verified row into its effect, once.
create function najm_otp_finish(p_secret text, p_id uuid, p_user uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r najm_wa_otp; uid uuid; em text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into r from najm_wa_otp where id = p_id for update;
  if r.id is null then return jsonb_build_object('status','none'); end if;
  if r.status in ('pending','confirm') and r.expires_at < now() then return jsonb_build_object('status','expired'); end if;
  if r.status <> 'verified' then return jsonb_build_object('status', r.status, 'purpose', r.purpose); end if;
  if r.purpose = 'verify' then
    if p_user is null or r.user_id is distinct from p_user then return jsonb_build_object('status','auth'); end if;
    if exists (select 1 from najm_phone where phone = r.phone and user_id <> p_user) then
      update najm_wa_otp set status = 'used' where id = p_id;
      return jsonb_build_object('status','phone_used');
    end if;
    insert into najm_phone (user_id, phone) values (p_user, r.phone)
      on conflict (user_id) do update set phone = excluded.phone, verified_at = now();
    update najm_profiles set phone = r.phone where id = p_user;
    update najm_wa_otp set status = 'used' where id = p_id;
    return jsonb_build_object('status','done', 'purpose','verify', 'phone', r.phone);
  end if;
  select user_id into uid from najm_phone where phone = r.phone;
  update najm_wa_otp set status = 'used' where id = p_id;
  if uid is null then return jsonb_build_object('status','no_account', 'purpose','login'); end if;
  select email into em from auth.users where id = uid;
  return jsonb_build_object('status','done', 'purpose','login', 'email', em);
end $$;

create function najm_otp_check(p_secret text, p_id uuid, p_code_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r najm_wa_otp;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into r from najm_wa_otp where id = p_id for update;
  if r.id is null or r.code_hash is null then return jsonb_build_object('ok', false, 'error','none'); end if;
  if r.status <> 'pending' then return jsonb_build_object('ok', r.status = 'verified', 'error', r.status); end if;
  if r.expires_at < now() then return jsonb_build_object('ok', false, 'error','expired'); end if;
  if r.attempts >= 5 then return jsonb_build_object('ok', false, 'error','locked'); end if;
  if r.code_hash = p_code_hash then
    update najm_wa_otp set status = 'verified' where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  update najm_wa_otp set attempts = attempts + 1 where id = p_id;
  return jsonb_build_object('ok', false, 'error', case when r.attempts + 1 >= 5 then 'locked' else 'wrong' end, 'left', 4 - r.attempts);
end $$;

-- inbound WhatsApp message carrying the one-tap token: the sender's number is the proof.
create function najm_otp_inbound(p_secret text, p_phone text, p_token text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r najm_wa_otp;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into r from najm_wa_otp where token = upper(p_token) for update;
  if r.id is null or r.status <> 'pending' or r.expires_at < now() then return jsonb_build_object('status','expired'); end if;
  if r.phone is not null and r.phone <> p_phone then return jsonb_build_object('status','mismatch'); end if;
  if r.purpose = 'verify' then
    if exists (select 1 from najm_phone where phone = p_phone and user_id <> r.user_id) then return jsonb_build_object('status','phone_used'); end if;
    update najm_wa_otp set phone = p_phone, status = 'verified' where id = r.id;
    return jsonb_build_object('status','verified', 'purpose','verify');
  end if;
  if not exists (select 1 from najm_phone where phone = p_phone) then
    update najm_wa_otp set phone = p_phone, status = 'verified' where id = r.id;
    return jsonb_build_object('status','no_account', 'purpose','login');
  end if;
  update najm_wa_otp set phone = p_phone, status = 'confirm' where id = r.id;
  return jsonb_build_object('status','confirm', 'purpose','login', 'ua', r.ua);
end $$;

create function najm_otp_confirm(p_secret text, p_phone text, p_yes boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare rid uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select id into rid from najm_wa_otp where phone = p_phone and status = 'confirm' and expires_at > now() order by created_at desc limit 1;
  if rid is null then return false; end if;
  update najm_wa_otp set status = case when p_yes then 'verified' else 'denied' end where id = rid;
  return true;
end $$;

