-- najm v4: "Najm team on WhatsApp" add-on
create table if not exists public.najm_wa (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text unique,               -- E.164 digits without +, e.g. 201012345678
  verified boolean not null default false,
  code text, code_exp timestamptz,
  active_project uuid references public.najm_projects(id) on delete set null,
  addon_until timestamptz,
  msgs_left int not null default 0,
  designs_left int not null default 0,
  alerts boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.najm_wa enable row level security;
create policy najm_wa_sel on public.najm_wa for select using (user_id = auth.uid());
create policy najm_wa_upd on public.najm_wa for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.najm_wa_log (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  phone text, direction text not null, agent text, body text,
  created_at timestamptz not null default now()
);
alter table public.najm_wa_log enable row level security;
create policy najm_wa_log_sel on public.najm_wa_log for select using (user_id = auth.uid());

create or replace function public.najm_secret_ok(p text) returns boolean language sql stable security definer set search_path=public as $$
  select p is not null and p = (select value from najm_settings where key = 'cron_secret')
$$;

-- owner starts linking from the hub: stores phone + 6-digit code
create or replace function public.najm_wa_start(p_phone text, p_project uuid)
returns text language plpgsql security definer set search_path=public as $$
declare c text; ph text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  ph := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  if ph ~ '^01\d{9}$' then ph := '2' || ph; end if;
  if length(ph) < 10 then raise exception 'bad phone'; end if;
  if exists (select 1 from najm_wa where phone = ph and user_id <> auth.uid() and verified) then raise exception 'phone used'; end if;
  c := lpad((floor(random()*1000000))::int::text, 6, '0');
  insert into najm_wa(user_id, phone, verified, code, code_exp, active_project)
    values (auth.uid(), ph, false, c, now() + interval '30 minutes', p_project)
  on conflict (user_id) do update set phone = excluded.phone, verified = false, code = excluded.code, code_exp = excluded.code_exp,
    active_project = coalesce(excluded.active_project, najm_wa.active_project);
  return c;
end $$;
grant execute on function public.najm_wa_start(text, uuid) to authenticated;

-- webhook: verify a code sent from a phone
create or replace function public.najm_wa_verify(p_secret text, p_phone text, p_code text)
returns boolean language plpgsql security definer set search_path=public as $$
declare ok boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_wa set verified = true, code = null where phone = p_phone and code = p_code and code_exp > now() returning true into ok;
  return coalesce(ok, false);
end $$;

-- webhook: everything the agents need about the sender
create or replace function public.najm_wa_context(p_secret text, p_phone text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare w najm_wa; pf najm_profiles; pr najm_projects; projs jsonb; ev jsonb;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into w from najm_wa where phone = p_phone and verified;
  if w.user_id is null then return null; end if;
  select * into pf from najm_profiles where id = w.user_id;
  select * into pr from najm_projects where id = w.active_project and owner = w.user_id;
  if pr.id is null then select * into pr from najm_projects where owner = w.user_id order by updated_at desc limit 1; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'slug', slug) order by updated_at desc), '[]') into projs from najm_projects where owner = w.user_id;
  select coalesce(jsonb_agg(jsonb_build_object('t', type, 'd', data, 'total', total, 'at', created_at) order by id desc), '[]') into ev
    from (select * from najm_events where project_id = pr.id and type <> 'visit' and created_at > now() - interval '30 days' order by id desc limit 300) x;
  return jsonb_build_object(
    'user_id', w.user_id, 'name', pf.full_name, 'credits', pf.credits, 'plan', najm_effective_plan(pf.plan, pf.plan_expires_at),
    'addon_until', w.addon_until, 'msgs_left', w.msgs_left, 'designs_left', w.designs_left,
    'project', case when pr.id is null then null else jsonb_build_object('id', pr.id, 'name', pr.name, 'slug', pr.slug, 'kind', pr.kind, 'memory', pr.memory, 'published', pr.published, 'html_len', length(coalesce(pr.html,''))) end,
    'projects', projs, 'events', ev,
    'visits_7d', (select count(*) from najm_events where project_id = pr.id and type = 'visit' and created_at > now() - interval '7 days'));
end $$;

create or replace function public.najm_wa_html(p_secret text, p_project uuid)
returns text language plpgsql stable security definer set search_path=public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return (select html from najm_projects where id = p_project);
end $$;

create or replace function public.najm_wa_save_html(p_secret text, p_project uuid, p_html text, p_note text)
returns void language plpgsql security definer set search_path=public as $$
declare o uuid;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_projects set html = p_html, updated_at = now() where id = p_project returning owner into o;
  insert into najm_messages(project_id, owner, role, content) values (p_project, o, 'assistant', '[واتساب] ' || coalesce(p_note, 'تم.'));
end $$;

create or replace function public.najm_wa_set_project(p_secret text, p_phone text, p_project uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare ok boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_wa w set active_project = p_project where phone = p_phone and verified
    and exists (select 1 from najm_projects where id = p_project and owner = w.user_id) returning true into ok;
  return coalesce(ok, false);
end $$;

-- spend: kind = 'msg' | 'design' | 'credits:<n>'
create or replace function public.najm_wa_spend(p_secret text, p_user uuid, p_kind text)
returns boolean language plpgsql security definer set search_path=public as $$
declare ok boolean; n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  if p_kind = 'msg' then
    update najm_wa set msgs_left = msgs_left - 1 where user_id = p_user and addon_until > now() and msgs_left > 0 returning true into ok;
  elsif p_kind = 'design' then
    update najm_wa set designs_left = designs_left - 1 where user_id = p_user and addon_until > now() and designs_left > 0 returning true into ok;
  elsif p_kind like 'credits:%' then
    n := substring(p_kind from 9)::int;
    if n <= 0 or n > 300 then return false; end if;
    update najm_profiles set credits = credits - n where id = p_user and credits >= n returning true into ok;
    if ok then insert into najm_credit_log(user_id, delta, reason) values (p_user, -n, 'whatsapp edit'); end if;
  end if;
  return coalesce(ok, false);
end $$;

create or replace function public.najm_wa_log_add(p_secret text, p_user uuid, p_phone text, p_dir text, p_agent text, p_body text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  insert into najm_wa_log(user_id, phone, direction, agent, body) values (p_user, p_phone, p_dir, p_agent, left(p_body, 4000));
end $$;

-- recent conversation for context
create or replace function public.najm_wa_history(p_secret text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('dir', direction, 'agent', agent, 'body', body) order by id)
    from (select * from najm_wa_log where phone = p_phone and created_at > now() - interval '12 hours' order by id desc limit 16) x), '[]');
end $$;

-- who to alert when a site records an order/booking/review
create or replace function public.najm_wa_owner_for_slug(p_secret text, p_slug text)
returns table(phone text, user_id uuid, project_name text) language plpgsql stable security definer set search_path=public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return query select w.phone, w.user_id, p.name from najm_projects p join najm_wa w on w.user_id = p.owner
    where p.slug = lower(p_slug) and p.published and w.verified and w.alerts and w.addon_until > now();
end $$;

-- linked owners with an active add-on (for nightly WhatsApp reports)
create or replace function public.najm_wa_report_targets(p_secret text)
returns table(phone text, user_id uuid, project_id uuid) language plpgsql stable security definer set search_path=public as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return query select w.phone, w.user_id, p.id from najm_wa w join najm_projects p on p.owner = w.user_id
    where w.verified and w.addon_until > now() and p.published and p.report_enabled;
end $$;

revoke execute on function public.najm_wa_verify(text,text,text), public.najm_wa_context(text,text), public.najm_wa_html(text,uuid),
  public.najm_wa_save_html(text,uuid,text,text), public.najm_wa_set_project(text,text,uuid), public.najm_wa_spend(text,uuid,text),
  public.najm_wa_log_add(text,uuid,text,text,text,text), public.najm_wa_history(text,text), public.najm_wa_owner_for_slug(text,text),
  public.najm_wa_report_targets(text) from public;
grant execute on function public.najm_wa_verify(text,text,text), public.najm_wa_context(text,text), public.najm_wa_html(text,uuid),
  public.najm_wa_save_html(text,uuid,text,text), public.najm_wa_set_project(text,text,uuid), public.najm_wa_spend(text,uuid,text),
  public.najm_wa_log_add(text,uuid,text,text,text,text), public.najm_wa_history(text,text), public.najm_wa_owner_for_slug(text,text),
  public.najm_wa_report_targets(text) to anon, authenticated;

-- payments: plan 'wa' extends the WhatsApp add-on instead of replacing the main plan
create or replace function public.najm_review_payment(p_id uuid, p_approve boolean, p_credits int)
returns void language plpgsql security definer set search_path=public as $$
declare pay najm_payments;
begin
  if not najm_is_admin() then raise exception 'forbidden'; end if;
  select * into pay from najm_payments where id = p_id for update;
  if pay.status <> 'pending' then raise exception 'already reviewed'; end if;
  update najm_payments set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now() where id = p_id;
  if not p_approve then return; end if;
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
end $$;
