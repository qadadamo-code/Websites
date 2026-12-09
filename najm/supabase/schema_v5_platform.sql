-- najm v5: account, rewards, referrals, notifications, support chat, admin console
alter table najm_profiles add column if not exists avatar_url text;
alter table najm_profiles add column if not exists company text;
alter table najm_profiles add column if not exists ref_code text unique;
alter table najm_profiles add column if not exists referred_by uuid references auth.users(id) on delete set null;
alter table najm_profiles add column if not exists suspended boolean not null default false;
alter table najm_profiles add column if not exists last_seen_at timestamptz;
alter table najm_projects add column if not exists building_since timestamptz;

update najm_profiles set ref_code = lower(substr(md5(id::text), 1, 7)) where ref_code is null;
create or replace function public.najm_profile_defaults() returns trigger language plpgsql as $$
begin
  if new.ref_code is null then new.ref_code := lower(substr(md5(new.id::text || clock_timestamp()::text), 1, 7)); end if;
  return new;
end $$;
drop trigger if exists najm_profile_defaults on najm_profiles;
create trigger najm_profile_defaults before insert on najm_profiles for each row execute function najm_profile_defaults();

-- profile self-update (only safe columns)
create or replace function public.najm_update_profile(p_name text, p_phone text, p_company text, p_avatar text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update najm_profiles set full_name = nullif(trim(p_name), ''), phone = nullif(trim(p_phone), ''),
    company = nullif(trim(p_company), ''), avatar_url = nullif(p_avatar, '') where id = auth.uid();
end $$;

create or replace function public.najm_touch() returns void language sql security definer set search_path=public as $$
  update najm_profiles set last_seen_at = now() where id = auth.uid()
$$;

-- consume cap raised for premium models (up to 5,000 credits per build)
create or replace function public.najm_consume(p_cost int, p_reason text)
returns int language plpgsql security definer set search_path=public as $$
declare left_ int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_cost <= 0 or p_cost > 5000 then raise exception 'bad cost'; end if;
  update najm_profiles set credits = greatest(credits - p_cost, 0) where id = auth.uid() returning credits into left_;
  insert into najm_credit_log(user_id, delta, reason) values (auth.uid(), -p_cost, p_reason);
  return left_;
end $$;

-- notifications
create table if not exists public.najm_notifications (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'info', title text not null, body text, link text,
  created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists najm_notif_user on najm_notifications(user_id, id desc);
alter table najm_notifications enable row level security;
drop policy if exists najm_notif_sel on najm_notifications;
create policy najm_notif_sel on najm_notifications for select using (user_id = auth.uid());
drop policy if exists najm_notif_upd on najm_notifications;
create policy najm_notif_upd on najm_notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.najm_notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path=public as $$
  insert into najm_notifications(user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link)
$$;
revoke execute on function public.najm_notify(uuid, text, text, text, text) from anon, authenticated;

create or replace function public.najm_notify_admins(p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path=public as $$
  insert into najm_notifications(user_id, kind, title, body, link)
  select id, p_kind, p_title, p_body, p_link from najm_profiles where is_admin
$$;
revoke execute on function public.najm_notify_admins(text, text, text, text) from anon, authenticated;

-- new payment -> admins notified
create or replace function public.najm_on_payment() returns trigger language plpgsql security definer set search_path=public as $$
begin
  perform najm_notify_admins('payment', 'دفعة جديدة بانتظار التفعيل', new.plan || ' · ' || new.amount_egp || ' EGP · ' || new.method, '/admin?tab=payments');
  return new;
end $$;
drop trigger if exists najm_on_payment on najm_payments;
create trigger najm_on_payment after insert on najm_payments for each row execute function najm_on_payment();

create or replace function public.najm_on_help() returns trigger language plpgsql security definer set search_path=public as $$
begin
  perform najm_notify_admins('help', 'طلب «فريق بلانت يكمّلها»', left(coalesce(new.message, ''), 140), '/admin?tab=help');
  return new;
end $$;
drop trigger if exists najm_on_help on najm_help_requests;
create trigger najm_on_help after insert on najm_help_requests for each row execute function najm_on_help();

-- payment review also notifies the user
create or replace function public.najm_review_payment(p_id uuid, p_approve boolean, p_credits int)
returns void language plpgsql security definer set search_path=public as $$
declare pay najm_payments;
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  select * into pay from najm_payments where id = p_id for update;
  if pay.status <> 'pending' then raise exception 'already reviewed'; end if;
  update najm_payments set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now() where id = p_id;
  if not p_approve then
    perform najm_notify(pay.user_id, 'payment', 'ما قدرنا نأكد التحويل', 'راجعنا الإيصال وما لقينا التحويل. كلّمنا من الدعم الفني ومنحلّها سوا.', '/account?tab=payments');
    return;
  end if;
  if pay.plan = 'wa' then
    insert into najm_wa(user_id, addon_until, msgs_left, designs_left) values (pay.user_id, now() + interval '30 days', 600, 25)
    on conflict (user_id) do update set addon_until = greatest(coalesce(najm_wa.addon_until, now()), now()) + interval '30 days',
      msgs_left = najm_wa.msgs_left + 600, designs_left = najm_wa.designs_left + 25;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, 0, 'payment wa addon');
  else
    update najm_profiles set credits = credits + p_credits, plan = pay.plan,
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), now()) + interval '30 days'
    where id = pay.user_id;
    update najm_projects set archived_at = null where owner = pay.user_id;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, p_credits, 'payment '||pay.plan);
  end if;
  perform najm_notify(pay.user_id, 'payment', 'تم تفعيل باقتك', 'باقتك اشتغلت والكريدت انضاف لحسابك. يلا نبني.', '/account?tab=plan');
end $$;

-- support chat (one conversation per user)
create table if not exists public.najm_support (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sender text not null check (sender in ('user','admin')),
  body text not null default '', attachment text,
  created_at timestamptz not null default now(),
  seen_by_admin boolean not null default false, seen_by_user boolean not null default false
);
create index if not exists najm_support_user on najm_support(user_id, id);
alter table najm_support enable row level security;
drop policy if exists najm_support_sel on najm_support;
create policy najm_support_sel on najm_support for select using (user_id = auth.uid() or najm_is_admin());
drop policy if exists najm_support_ins on najm_support;
create policy najm_support_ins on najm_support for insert with check (
  (sender = 'user' and user_id = auth.uid()) or (sender = 'admin' and najm_is_admin()));
drop policy if exists najm_support_upd on najm_support;
create policy najm_support_upd on najm_support for update using (user_id = auth.uid() or najm_is_admin());

create or replace function public.najm_on_support() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.sender = 'admin' then
    perform najm_notify(new.user_id, 'support', 'رد جديد من الدعم الفني', left(new.body, 140), '#support');
  else
    perform najm_notify_admins('support', 'رسالة دعم جديدة', left(new.body, 140), '/admin?tab=support');
  end if;
  return new;
end $$;
drop trigger if exists najm_on_support on najm_support;
create trigger najm_on_support after insert on najm_support for each row execute function najm_on_support();

-- rewards (offers) and referrals
create table if not exists public.najm_rewards (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, credits int not null, created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table najm_rewards enable row level security;
drop policy if exists najm_rewards_sel on najm_rewards;
create policy najm_rewards_sel on najm_rewards for select using (user_id = auth.uid() or najm_is_admin());

create or replace function public.najm_set_referrer(p_code text)
returns void language plpgsql security definer set search_path=public as $$
declare ref uuid;
begin
  if auth.uid() is null then return; end if;
  select id into ref from najm_profiles where ref_code = lower(trim(p_code)) and id <> auth.uid();
  if ref is null then return; end if;
  update najm_profiles set referred_by = ref where id = auth.uid() and referred_by is null
    and created_at > now() - interval '2 days';
end $$;

create or replace function public.najm_claim_reward(p_kind text)
returns int language plpgsql security definer set search_path=public as $$
declare me najm_profiles; ok boolean := false; amt int := 0;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into me from najm_profiles where id = auth.uid();
  if exists(select 1 from najm_rewards where user_id = me.id and kind = p_kind) then raise exception 'ALREADY'; end if;
  if p_kind = 'profile' then amt := 300; ok := me.full_name is not null and me.phone is not null and me.avatar_url is not null;
  elsif p_kind = 'first_build' then amt := 300; ok := exists(select 1 from najm_projects where owner = me.id and html is not null);
  elsif p_kind = 'first_publish' then amt := 500; ok := exists(select 1 from najm_projects where owner = me.id and published);
  elsif p_kind = 'three_projects' then amt := 700; ok := (select count(*) from najm_projects where owner = me.id and html is not null) >= 3;
  elsif p_kind = 'first_payment' then amt := 1000; ok := exists(select 1 from najm_payments where user_id = me.id and status = 'approved');
  else raise exception 'UNKNOWN'; end if;
  if not ok then raise exception 'NOT_YET'; end if;
  insert into najm_rewards(user_id, kind, credits) values (me.id, p_kind, amt);
  update najm_profiles set credits = credits + amt where id = me.id;
  insert into najm_credit_log(user_id, delta, reason) values (me.id, amt, 'reward ' || p_kind);
  -- referral bonus: when a referred user gets their first build, the referrer earns 1,000
  if p_kind = 'first_build' and me.referred_by is not null
     and not exists(select 1 from najm_rewards where user_id = me.referred_by and kind = 'ref:' || me.id) then
    insert into najm_rewards(user_id, kind, credits) values (me.referred_by, 'ref:' || me.id, 1000);
    update najm_profiles set credits = credits + 1000 where id = me.referred_by;
    insert into najm_credit_log(user_id, delta, reason) values (me.referred_by, 1000, 'referral');
    perform najm_notify(me.referred_by, 'reward', 'كسبت 1,000 كريدت', 'صاحبك اللي دعيته بنى أول موقع له.', '/account?tab=referral');
  end if;
  return amt;
end $$;

create or replace function public.najm_my_referrals()
returns table(joined bigint, earned bigint) language sql stable security definer set search_path=public as $$
  select (select count(*) from najm_profiles where referred_by = auth.uid()),
         (select coalesce(sum(credits), 0) from najm_rewards where user_id = auth.uid() and kind like 'ref:%')
$$;

-- admin console
create or replace function public.najm_admin_stats()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r jsonb;
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'users', (select count(*) from najm_profiles),
    'new7', (select count(*) from najm_profiles where created_at > now() - interval '7 days'),
    'new30', (select count(*) from najm_profiles where created_at > now() - interval '30 days'),
    'active7', (select count(*) from najm_profiles where last_seen_at > now() - interval '7 days'),
    'paying', (select count(*) from najm_profiles where plan <> 'free' and plan_expires_at > now()),
    'byPlan', (select coalesce(jsonb_object_agg(pl, c), '{}'::jsonb) from (select najm_effective_plan(plan, plan_expires_at) pl, count(*) c from najm_profiles group by 1) x),
    'expiring7', (select count(*) from najm_profiles where plan <> 'free' and plan_expires_at between now() and now() + interval '7 days'),
    'waActive', (select count(*) from najm_wa where addon_until > now()),
    'revenueMonth', (select coalesce(sum(amount_egp), 0) from najm_payments where status = 'approved' and reviewed_at >= date_trunc('month', now())),
    'revenueAll', (select coalesce(sum(amount_egp), 0) from najm_payments where status = 'approved'),
    'pending', (select count(*) from najm_payments where status = 'pending'),
    'projects', (select count(*) from najm_projects),
    'published', (select count(*) from najm_projects where published),
    'builds7', (select count(*) from najm_credit_log where delta < 0 and (reason like 'build%' or reason like 'edit%') and created_at > now() - interval '7 days'),
    'credits30', (select coalesce(-sum(delta), 0) from najm_credit_log where delta < 0 and created_at > now() - interval '30 days'),
    'supportOpen', (select count(distinct user_id) from najm_support where sender = 'user' and not seen_by_admin),
    'helpNew', (select count(*) from najm_help_requests where status = 'new'),
    'signups', (select jsonb_agg(jsonb_build_object('d', d::date, 'n', (select count(*) from najm_profiles where created_at::date = d::date)) order by d)
                from generate_series(current_date - 29, current_date, interval '1 day') d),
    'revenue', (select jsonb_agg(jsonb_build_object('d', d::date, 'n', (select coalesce(sum(amount_egp), 0) from najm_payments where status = 'approved' and reviewed_at::date = d::date)) order by d)
                from generate_series(current_date - 29, current_date, interval '1 day') d),
    'builds', (select jsonb_agg(jsonb_build_object('d', d::date, 'n', (select count(*) from najm_credit_log where delta < 0 and (reason like 'build%' or reason like 'edit%') and created_at::date = d::date)) order by d)
                from generate_series(current_date - 29, current_date, interval '1 day') d),
    'models', (select coalesce(jsonb_object_agg(m, c), '{}'::jsonb) from (select split_part(reason, ' ', 3) m, count(*) c from najm_credit_log where delta < 0 and (reason like 'build%' or reason like 'edit%') and created_at > now() - interval '30 days' group by 1 order by 2 desc limit 8) x)
  ) into r;
  return r;
end $$;

drop function if exists public.najm_admin_users();
create or replace function public.najm_admin_users()
returns table(id uuid, email text, full_name text, phone text, company text, avatar_url text, credits int, plan text, plan_expires_at timestamptz,
  is_admin boolean, suspended boolean, created_at timestamptz, last_seen_at timestamptz, projects bigint, published bigint, paid bigint, spent bigint, referred bigint)
language sql security definer set search_path=public as $$
  select p.id, u.email::text, p.full_name, p.phone, p.company, p.avatar_url, p.credits, p.plan, p.plan_expires_at, p.is_admin, p.suspended, p.created_at, p.last_seen_at,
    (select count(*) from najm_projects x where x.owner = p.id),
    (select count(*) from najm_projects x where x.owner = p.id and x.published),
    (select coalesce(sum(amount_egp), 0) from najm_payments y where y.user_id = p.id and y.status = 'approved'),
    (select coalesce(-sum(delta), 0) from najm_credit_log z where z.user_id = p.id and z.delta < 0),
    (select count(*) from najm_profiles r where r.referred_by = p.id)
  from najm_profiles p join auth.users u on u.id = p.id
  where najm_is_admin() order by p.created_at desc
$$;

create or replace function public.najm_admin_set_plan(p_user uuid, p_plan text, p_days int, p_credits int)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  update najm_profiles set plan = p_plan,
    plan_expires_at = case when p_plan = 'free' then null else now() + make_interval(days => greatest(p_days, 1)) end,
    credits = credits + greatest(p_credits, 0) where id = p_user;
  insert into najm_credit_log(user_id, delta, reason) values (p_user, greatest(p_credits, 0), 'admin plan ' || p_plan);
  perform najm_notify(p_user, 'plan', 'تم تحديث باقتك', 'باقتك الحالية: ' || p_plan, '/account?tab=plan');
end $$;

create or replace function public.najm_admin_suspend(p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  update najm_profiles set suspended = p_on where id = p_user and not is_admin;
  if p_on then update najm_projects set published = false where owner = p_user; end if;
end $$;

create or replace function public.najm_admin_broadcast(p_title text, p_body text, p_link text, p_plan text default null)
returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  insert into najm_notifications(user_id, kind, title, body, link)
  select id, 'news', p_title, p_body, nullif(p_link, '') from najm_profiles
  where p_plan is null or p_plan = '' or najm_effective_plan(plan, plan_expires_at) = p_plan;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.najm_admin_support_threads()
returns table(user_id uuid, email text, full_name text, last_body text, last_at timestamptz, unread bigint)
language sql stable security definer set search_path=public as $$
  select s.user_id, u.email::text, p.full_name,
    (select body from najm_support x where x.user_id = s.user_id order by id desc limit 1),
    max(s.created_at), count(*) filter (where s.sender = 'user' and not s.seen_by_admin)
  from najm_support s join auth.users u on u.id = s.user_id left join najm_profiles p on p.id = s.user_id
  where najm_is_admin() group by s.user_id, u.email, p.full_name order by max(s.created_at) desc
$$;
