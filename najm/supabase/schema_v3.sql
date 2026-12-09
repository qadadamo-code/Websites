-- najm v3: model-based credits, plan expiry, site chat billing
alter table najm_profiles add column if not exists plan_expires_at timestamptz;
alter table najm_projects add column if not exists archived_at timestamptz;

create or replace function public.najm_effective_plan(p_plan text, p_exp timestamptz)
returns text language sql immutable as $$
  select case when p_plan = 'free' or p_exp is null or p_exp > now() then p_plan else 'free' end
$$;

create or replace function public.najm_consume(p_cost int, p_reason text)
returns int language plpgsql security definer set search_path=public as $$
declare left_ int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_cost <= 0 or p_cost > 300 then raise exception 'bad cost'; end if;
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
    update najm_profiles set credits = credits + p_credits, plan = pay.plan,
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), now()) + interval '30 days'
    where id = pay.user_id;
    update najm_projects set archived_at = null where owner = pay.user_id;
    insert into najm_credit_log(user_id, delta, reason) values (pay.user_id, p_credits, 'payment '||pay.plan);
  end if;
end $$;

create or replace function public.najm_public_site(p_slug text)
returns table(html text, plan text) language sql stable security definer set search_path=public as $$
  select pr.html, najm_effective_plan(pf.plan, pf.plan_expires_at) from najm_projects pr join najm_profiles pf on pf.id = pr.owner
  where pr.slug = p_slug and pr.published and pr.archived_at is null limit 1
$$;

-- 1 credit per answered visitor message on a published site, charged to the owner
create or replace function public.najm_charge_site(p_slug text, p_cost int)
returns boolean language plpgsql security definer set search_path=public as $$
declare o uuid; ok boolean;
begin
  if p_cost <= 0 or p_cost > 5 then return false; end if;
  select owner into o from najm_projects where slug = p_slug and published and archived_at is null limit 1;
  if o is null then return false; end if;
  update najm_profiles set credits = credits - p_cost where id = o and credits >= p_cost returning true into ok;
  if ok then insert into najm_credit_log(user_id, delta, reason) values (o, -p_cost, 'site chat '||p_slug); end if;
  return coalesce(ok, false);
end $$;
grant execute on function public.najm_charge_site(text,int) to anon, authenticated;

-- daily: archive (unpublish) projects of users whose paid plan lapsed > 90 days ago. Reversible on renewal.
create or replace function public.najm_cron_archive(p_secret text)
returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if p_secret is distinct from (select value from najm_settings where key = 'cron_secret') then raise exception 'forbidden'; end if;
  update najm_projects pr set archived_at = now()
  from najm_profiles pf where pf.id = pr.owner and pr.archived_at is null
    and pf.plan <> 'free' and pf.plan_expires_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.najm_cron_archive(text) to anon;
