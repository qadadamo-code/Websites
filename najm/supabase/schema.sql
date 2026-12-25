-- Najm schema (lives in Supabase project "Planet Co", tables prefixed najm_)
create table if not exists public.najm_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text, phone text,
  credits int not null default 30,
  plan text not null default 'free',
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.najm_projects (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null default 'مشروع جديد',
  slug text unique,
  kind text not null default 'website',
  prompt text, html text,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists najm_projects_owner on public.najm_projects(owner);
create table if not exists public.najm_messages (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists najm_messages_project on public.najm_messages(project_id, id);
create table if not exists public.najm_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null, amount_egp int not null,
  method text not null, reference text, receipt_path text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), reviewed_at timestamptz
);
create table if not exists public.najm_help_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.najm_projects(id) on delete set null,
  phone text, message text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create table if not exists public.najm_credit_log (
  id bigserial primary key, user_id uuid not null references auth.users(id) on delete cascade,
  delta int not null, reason text, created_at timestamptz not null default now()
);
alter table public.najm_profiles enable row level security;
alter table public.najm_projects enable row level security;
alter table public.najm_messages enable row level security;
alter table public.najm_payments enable row level security;
alter table public.najm_help_requests enable row level security;
alter table public.najm_credit_log enable row level security;

create or replace function public.najm_is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select is_admin from najm_profiles where id = auth.uid()), false) $$;

create policy najm_profiles_sel on public.najm_profiles for select using (id = auth.uid() or najm_is_admin());
create policy najm_projects_sel on public.najm_projects for select using (owner = auth.uid() or najm_is_admin());
create policy najm_projects_ins on public.najm_projects for insert with check (owner = auth.uid());
create policy najm_projects_upd on public.najm_projects for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy najm_projects_del on public.najm_projects for delete using (owner = auth.uid());
create policy najm_messages_sel on public.najm_messages for select using (owner = auth.uid() or najm_is_admin());
create policy najm_messages_ins on public.najm_messages for insert with check (owner = auth.uid() and exists(select 1 from najm_projects p where p.id = project_id and p.owner = auth.uid()));
create policy najm_payments_sel on public.najm_payments for select using (user_id = auth.uid() or najm_is_admin());
create policy najm_payments_ins on public.najm_payments for insert with check (user_id = auth.uid() and status = 'pending');
create policy najm_help_sel on public.najm_help_requests for select using (user_id = auth.uid() or najm_is_admin());
create policy najm_help_ins on public.najm_help_requests for insert with check (user_id = auth.uid());
create policy najm_help_upd on public.najm_help_requests for update using (najm_is_admin());
create policy najm_credit_sel on public.najm_credit_log for select using (user_id = auth.uid() or najm_is_admin());

create or replace function public.najm_ensure_profile(p_name text default null, p_phone text default null)
returns public.najm_profiles language plpgsql security definer set search_path=public as $$
declare r najm_profiles; meta jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select raw_user_meta_data into meta from auth.users where id = auth.uid();
  insert into najm_profiles(id, full_name, phone)
  values (auth.uid(), coalesce(p_name, meta->>'full_name'), coalesce(p_phone, meta->>'phone'))
  on conflict (id) do update set full_name = coalesce(excluded.full_name, najm_profiles.full_name),
                                 phone = coalesce(excluded.phone, najm_profiles.phone);
  select * into r from najm_profiles where id = auth.uid();
  return r;
end $$;

create or replace function public.najm_consume(p_cost int, p_reason text)
returns int language plpgsql security definer set search_path=public as $$
declare left_ int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_cost <= 0 or p_cost > 50 then raise exception 'bad cost'; end if;
  update najm_profiles set credits = greatest(credits - p_cost, 0) where id = auth.uid() returning credits into left_;
  insert into najm_credit_log(user_id, delta, reason) values (auth.uid(), -p_cost, p_reason);
  return left_;
end $$;

create or replace function public.najm_review_payment(p_id uuid, p_approve boolean, p_credits int)
returns void language plpgsql security definer set search_path=public as $$
declare pay najm_payments;
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  select * into pay from najm_payments where id = p_id for update;
  if pay.status <> 'pending' then raise exception 'already reviewed'; end if;
  update najm_payments set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now() where id = p_id;
  if p_approve then
    update najm_profiles set credits = credits + p_credits, plan = pay.plan where id = pay.user_id;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, p_credits, 'payment '||pay.plan);
  end if;
end $$;

create or replace function public.najm_admin_grant(p_user uuid, p_credits int)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  update najm_profiles set credits = credits + p_credits where id = p_user;
  insert into najm_credit_log(user_id, delta, reason) values (p_user, p_credits, 'admin grant');
end $$;

create or replace function public.najm_admin_users()
returns table(id uuid, email text, full_name text, phone text, credits int, plan text, created_at timestamptz, projects bigint)
language sql security definer set search_path=public as $$
  select p.id, u.email::text, p.full_name, p.phone, p.credits, p.plan, p.created_at,
    (select count(*) from najm_projects x where x.owner = p.id)
  from najm_profiles p join auth.users u on u.id = p.id
  where najm_is_admin() order by p.created_at desc
$$;

create or replace function public.najm_public_site(p_slug text)
returns table(html text, plan text) language sql stable security definer set search_path=public as $$
  select pr.html, pf.plan from najm_projects pr join najm_profiles pf on pf.id = pr.owner
  where pr.slug = p_slug and pr.published limit 1
$$;

revoke execute on function public.najm_review_payment(uuid,boolean,int) from anon;
revoke execute on function public.najm_admin_grant(uuid,int) from anon;
revoke execute on function public.najm_admin_users() from anon;
revoke execute on function public.najm_consume(int,text) from anon;

insert into storage.buckets(id, name, public) values ('najm-receipts','najm-receipts', false) on conflict do nothing;
create policy najm_receipts_ins on storage.objects for insert to authenticated with check (bucket_id = 'najm-receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy najm_receipts_sel on storage.objects for select to authenticated using (bucket_id = 'najm-receipts' and ((storage.foldername(name))[1] = auth.uid()::text or public.najm_is_admin()));
