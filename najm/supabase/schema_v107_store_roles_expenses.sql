-- v107 (26 Dec 2026): store roles and store expenses. Additive: existing members keep exactly the access they had.
-- Two new permissions, also offered as fixed roles:
--   store   (role 'store', «المنتجات والمخزون»): products, stock and coupons; no site editing, no orders, no money figures.
--   finance (role 'accountant', «المحاسب»): sales report, profit, returns (read) and the store's expenses; no editing.
-- Store expenses: what the owner spends to run the store (shipping bills, ads, packaging, rent...), so the
-- report can show profit after expenses.

alter table public.najm_members drop constraint if exists najm_members_role_chk;
alter table public.najm_members add constraint najm_members_role_chk
  check (role = any (array['editor','orders','viewer','data','analyst','store','accountant','custom']));
alter table public.najm_members drop constraint if exists najm_members_perms_chk;
alter table public.najm_members add constraint najm_members_perms_chk
  check (perms is null or (perms <@ array['edit','orders','data','analytics','store','finance']::text[] and cardinality(perms) <= 6));

create or replace function public.najm_member_has(p_project uuid, p_perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case m.role
      when 'editor' then p_perm = 'edit'
      when 'orders' then p_perm = 'orders'
      when 'data' then p_perm = 'data'
      when 'analyst' then p_perm = 'analytics'
      when 'store' then p_perm = 'store'
      when 'accountant' then p_perm = 'finance'
      when 'custom' then p_perm = any(coalesce(m.perms, '{}'::text[]))
      else false end
    from najm_members m where m.project_id = p_project
      and m.email = lower(coalesce(auth.jwt() ->> 'email', '')) and m.email <> '' limit 1), false)
$$;

create or replace function public.najm_member_perms(p_project uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select case m.role
      when 'editor' then array['edit'] when 'orders' then array['orders'] when 'data' then array['data']
      when 'analyst' then array['analytics'] when 'store' then array['store'] when 'accountant' then array['finance']
      when 'custom' then coalesce(m.perms, '{}'::text[]) else '{}'::text[] end
  from najm_members m where m.project_id = p_project
    and m.email = lower(coalesce(auth.jwt() ->> 'email', '')) and m.email <> '' limit 1
$$;

create or replace function public.najm_clean_perms(p text[])
returns text[] language sql immutable set search_path = public as $$
  select coalesce(array_agg(x order by array_position(array['edit','orders','data','analytics','store','finance'], x)), '{}'::text[])
  from (select distinct x from unnest(coalesce(p, '{}'::text[])) x where x = any (array['edit','orders','data','analytics','store','finance'])) s
$$;

create or replace function public.najm_member_link(p_project uuid, p_role text, p_perms text[])
returns text language sql immutable set search_path = public as $$
  select '/' || case
    when p_role = 'editor' or (p_role = 'custom' and 'edit' = any(p_perms)) then 'build/' || p_project
    when p_role = 'orders' or (p_role = 'custom' and 'orders' = any(p_perms)) then 'p/' || p_project || '/orders'
    when p_role = 'store' or p_role = 'accountant' or (p_role = 'custom' and (p_perms && array['store','finance'])) then 'p/' || p_project || '/store'
    when p_role = 'data' or (p_role = 'custom' and 'data' = any(p_perms)) then 'p/' || p_project || '/data'
    when p_role = 'analyst' or (p_role = 'custom' and 'analytics' = any(p_perms)) then 'p/' || p_project || '/insights'
    else 'p/' || p_project || '/view' end
$$;

create or replace function public.najm_set_member_role(p_member bigint, p_role text, p_perms text[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare ps text[];
begin
  if p_role not in ('editor', 'orders', 'viewer', 'data', 'analyst', 'store', 'accountant', 'custom') then raise exception 'BAD_ROLE'; end if;
  ps := case when p_role = 'custom' then najm_clean_perms(p_perms) else null end;
  if p_role = 'custom' and cardinality(ps) = 0 then raise exception 'NO_PERMS'; end if;
  update najm_members set role = p_role, perms = ps where id = p_member and owner = auth.uid() and najm_owns(project_id);
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- the invite function: accept the two new roles and word their notice; the rest of it is unchanged
do $$
declare d text; nd text;
begin
  d := pg_get_functiondef('public.najm_invite_member(uuid,text,text,text[])'::regprocedure);
  nd := replace(d, $q$if r not in ('editor', 'orders', 'viewer', 'data', 'analyst', 'custom') then$q$, $q$if r not in ('editor', 'orders', 'viewer', 'data', 'analyst', 'store', 'accountant', 'custom') then$q$);
  if nd = d then raise exception 'v107: role list not found in najm_invite_member'; end if;
  d := nd;
  nd := replace(d, $q$when 'analyst' then 'للاطلاع على التحليلات.'$q$, $q$when 'analyst' then 'للاطلاع على التحليلات.' when 'store' then 'لإدارة المنتجات والمخزون والكوبونات.' when 'accountant' then 'للاطلاع على المبيعات والأرباح وتسجيل المصروفات.'$q$);
  if nd = d then raise exception 'v107: notice text not found in najm_invite_member'; end if;
  execute nd;
  -- the sales report: also open to the accountant
  d := pg_get_functiondef('public.najm_store_report(uuid,integer)'::regprocedure);
  nd := replace(d, 'najm_owns(p_project) or najm_member_edits(p_project) or najm_is_admin()', 'najm_owns(p_project) or najm_member_edits(p_project) or najm_member_has(p_project, ''finance'') or najm_is_admin()');
  if nd = d then raise exception 'v107: access check not found in najm_store_report'; end if;
  execute nd;
end $$;

-- row access for the two new permissions
drop policy if exists najm_products_store on public.najm_products;
create policy najm_products_store on public.najm_products for all
  using (najm_member_has(project_id, 'store')) with check (najm_member_has(project_id, 'store'));
-- the accountant reads product costs for the profit figure, without changing them
drop policy if exists najm_products_finance_read on public.najm_products;
create policy najm_products_finance_read on public.najm_products for select
  using (najm_member_has(project_id, 'finance'));
drop policy if exists najm_stock_store on public.najm_stock;
create policy najm_stock_store on public.najm_stock for all
  using (najm_member_has(project_id, 'store')) with check (najm_member_has(project_id, 'store'));
drop policy if exists najm_site_coupons_store on public.najm_site_coupons;
create policy najm_site_coupons_store on public.najm_site_coupons for all
  using (najm_member_has(project_id, 'store')) with check (najm_member_has(project_id, 'store'));
drop policy if exists najm_store_read_roles on public.najm_store;
create policy najm_store_read_roles on public.najm_store for select
  using (najm_member_has(project_id, 'store') or najm_member_has(project_id, 'finance'));
drop policy if exists najm_pay_orders_finance on public.najm_pay_orders;
create policy najm_pay_orders_finance on public.najm_pay_orders for select
  using (najm_member_has(project_id, 'finance'));
drop policy if exists najm_returns_finance on public.najm_returns;
create policy najm_returns_finance on public.najm_returns for select
  using (najm_member_has(project_id, 'finance'));

-- store expenses
create table if not exists public.najm_store_expenses (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  spent_on date not null default current_date,
  category text not null check (char_length(category) between 1 and 60),
  amount numeric(12,2) not null check (amount > 0 and amount <= 10000000),
  note text check (note is null or char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists najm_store_expenses_project on public.najm_store_expenses (project_id, spent_on desc);
alter table public.najm_store_expenses enable row level security;
drop policy if exists najm_store_expenses_rw on public.najm_store_expenses;
create policy najm_store_expenses_rw on public.najm_store_expenses for all
  using (najm_owns(project_id) or najm_member_edits(project_id) or najm_member_has(project_id, 'finance'))
  with check (najm_owns(project_id) or najm_member_edits(project_id) or najm_member_has(project_id, 'finance'));
revoke all on public.najm_store_expenses from anon;
grant select, insert, update, delete on public.najm_store_expenses to authenticated;
