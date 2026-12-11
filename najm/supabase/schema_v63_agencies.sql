-- NAJM v63: agencies. An agency applies with its name and logo; a Najm admin approves it. Clients who sign up through
-- the agency's invite link are its clients: the agency earns a higher commission on their payments (30% by default,
-- adjustable per agency or for all agencies by an admin), sees its client list, and its name and logo show to those
-- clients as "managed by" next to Najm's own (co-branding, not a replacement of the Najm brand).
insert into najm_settings(key, value) values ('agency_rate', '0.30') on conflict (key) do nothing;

create table if not exists public.najm_agencies (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  logo text check (logo is null or (logo ~ '^https://[^\s"''<>]+$' and char_length(logo) <= 600)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rate numeric check (rate is null or (rate >= 0 and rate <= 0.5)),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.najm_agencies enable row level security;
revoke all on public.najm_agencies from anon, authenticated;
grant select on public.najm_agencies to authenticated;
drop policy if exists najm_agencies_sel on public.najm_agencies;
create policy najm_agencies_sel on public.najm_agencies for select to authenticated using (user_id = auth.uid() or najm_is_admin());

-- apply, or update the name and logo (a change after approval keeps the approval; a rejected agency can apply again)
create or replace function public.najm_agency_apply(p_name text, p_logo text default null) returns text
language plpgsql security definer set search_path = public as $$
declare nm text := left(trim(coalesce(p_name, '')), 80); lg text := nullif(trim(coalesce(p_logo, '')), '');
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  if char_length(nm) < 2 then raise exception 'NAME'; end if;
  if lg is not null and (lg !~ '^https://[^\s"''<>]+$' or char_length(lg) > 600) then raise exception 'LOGO'; end if;
  insert into najm_agencies(user_id, name, logo) values (auth.uid(), nm, lg)
    on conflict (user_id) do update set name = excluded.name, logo = excluded.logo,
      status = case when najm_agencies.status = 'rejected' then 'pending' else najm_agencies.status end;
  perform najm_notify(p.id, 'agency', 'طلب وكالة جديد', 'طلب «' || nm || '» الانضمام كوكالة.', '/admin?tab=users')
    from najm_profiles p where p.is_admin and not exists (select 1 from najm_agencies a where a.user_id = auth.uid() and a.status = 'approved');
  return (select status from najm_agencies where user_id = auth.uid());
end $$;

-- the agency's own view: status, rate, clients (display name, plan, joined) and what they earned it
create or replace function public.najm_my_agency() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a najm_agencies;
begin
  if auth.uid() is null then return null; end if;
  select * into a from najm_agencies where user_id = auth.uid();
  if a.user_id is null then return null; end if;
  return jsonb_build_object('name', a.name, 'logo', a.logo, 'status', a.status, 'note', a.note,
    'rate', case when a.status = 'approved' then coalesce(a.rate, least(greatest(najm_setting_num('agency_rate', 0.30), 0), 0.5)) end,
    'clients', case when a.status = 'approved' then coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(nullif(p.full_name, ''), '—'), 'plan', p.plan, 'joined', p.created_at,
        'earned', (select coalesce(sum(c.amount_egp), 0) from najm_commissions c where c.referrer = auth.uid() and c.referred = p.id and c.status = 'earned')) order by p.created_at desc)
      from najm_profiles p where p.referred_by = auth.uid()), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- for a client: the agency that manages them, when it is approved (name and logo only)
create or replace function public.najm_my_manager() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', a.name, 'logo', a.logo) from najm_profiles p join najm_agencies a on a.user_id = p.referred_by
  where p.id = auth.uid() and a.status = 'approved'
$$;

-- admin: list, decide and set a rate
create or replace function public.najm_agency_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_is_admin() then raise exception 'ADMIN_ONLY'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', a.name, 'logo', a.logo, 'status', a.status, 'rate', a.rate, 'note', a.note, 'created_at', a.created_at,
      'clients', (select count(*) from najm_profiles p where p.referred_by = a.user_id)) order by (a.status = 'pending') desc, a.created_at desc) from najm_agencies a), '[]'::jsonb)
    || jsonb_build_array(jsonb_build_object('default_rate', least(greatest(najm_setting_num('agency_rate', 0.30), 0), 0.5)));
end $$;

create or replace function public.najm_agency_decide(p_user uuid, p_status text, p_rate numeric default null, p_note text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not najm_is_admin() then raise exception 'ADMIN_ONLY'; end if;
  if p_status not in ('approved', 'rejected') then raise exception 'BAD_STATUS'; end if;
  if p_rate is not null and (p_rate < 0 or p_rate > 0.5) then raise exception 'BAD_RATE'; end if;
  update najm_agencies set status = p_status, rate = p_rate, note = left(nullif(trim(coalesce(p_note, '')), ''), 500), decided_at = now()
    where user_id = p_user returning name into nm;
  if nm is null then return false; end if;
  perform najm_notify(p_user, 'agency', case when p_status = 'approved' then 'تمت الموافقة على وكالتك' else 'لم تتم الموافقة على طلب الوكالة' end,
    case when p_status = 'approved' then 'صار «' || nm || '» وكالة في نجم. شارك رابط دعوتك مع عملائك من صفحة حسابك.' else coalesce(nullif(trim(coalesce(p_note, '')), ''), 'يمكنك تعديل الطلب وإرساله من جديد.') end,
    '/account?tab=referral');
  return true;
end $$;

-- the default agency rate, for all agencies without their own rate
create or replace function public.najm_agency_default_rate(p_rate numeric) returns numeric
language plpgsql security definer set search_path = public as $$
begin
  if not najm_is_admin() then raise exception 'ADMIN_ONLY'; end if;
  if p_rate is null or p_rate < 0 or p_rate > 0.5 then raise exception 'BAD_RATE'; end if;
  insert into najm_settings(key, value) values ('agency_rate', p_rate::text) on conflict (key) do update set value = excluded.value;
  return p_rate;
end $$;

-- commissions: an approved agency earns its agency rate; everyone else the referral rate, as before
create or replace function najm_commission_tg()
returns trigger language plpgsql security definer set search_path = public as $$
declare ref uuid; joined timestamptz; r numeric; base numeric; amt numeric; cid bigint; ag najm_agencies;
begin
  if new.status <> 'approved' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'approved' then return new; end if;
  if new.plan = 'domain' then return new; end if;
  select referred_by, created_at into ref, joined from najm_profiles where id = new.user_id;
  if ref is null or ref = new.user_id then return new; end if;
  if joined is null or joined > new.created_at then return new; end if;
  select * into ag from najm_agencies where user_id = ref and status = 'approved';
  if ag.user_id is not null then r := least(greatest(coalesce(ag.rate, najm_setting_num('agency_rate', 0.30)), 0), 0.5);
  else r := least(greatest(najm_setting_num('commission_rate', 0.20), 0), 0.5); end if;
  if r <= 0 then return new; end if;
  base := coalesce(new.amount_egp, 0);
  if new.method = 'paddle' then base := base * greatest(najm_setting_num('usd_egp_rate', 50), 0); end if;
  if base <= 0 then return new; end if;
  amt := round(base * r, 2);
  insert into najm_commissions(referrer, referred, payment_id, base_egp, rate, amount_egp)
  values (ref, new.user_id, new.id, round(base, 2), r, amt)
  on conflict (payment_id) do nothing
  returning id into cid;
  if cid is not null then
    perform najm_notify(ref, 'referral', case when ag.user_id is not null then 'عمولة جديدة من عملاء وكالتك' else 'عمولة جديدة من دعوتك' end,
      'أُضيفت ' || to_char(amt, 'FM999999990.00') || ' جنيه إلى رصيد عمولاتك بعد اشتراك أحد ' || case when ag.user_id is not null then 'عملائك.' else 'من دعوتهم.' end, '/account?tab=referral');
  end if;
  return new;
exception when others then
  raise warning 'najm_commission_tg: %', sqlerrm;
  return new;
end $$;
revoke all on function najm_commission_tg() from public, anon, authenticated;

revoke all on function public.najm_agency_apply(text, text), public.najm_my_agency(), public.najm_my_manager(), public.najm_agency_list(), public.najm_agency_decide(uuid, text, numeric, text), public.najm_agency_default_rate(numeric) from public, anon;
grant execute on function public.najm_agency_apply(text, text), public.najm_my_agency(), public.najm_my_manager(), public.najm_agency_list(), public.najm_agency_decide(uuid, text, numeric, text), public.najm_agency_default_rate(numeric) to authenticated;
