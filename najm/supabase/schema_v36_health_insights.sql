-- v36 (11 Dec 2026): health of published sites (script errors and Core Web Vitals reported by visitors' browsers)
-- and platform insights for admins (activation funnel, weekly retention, stars spent per feature).

create table if not exists public.najm_site_errors (
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  hash text not null,
  message text not null,
  source text,
  count int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (project_id, hash)
);
alter table public.najm_site_errors enable row level security;
drop policy if exists najm_site_errors_sel on public.najm_site_errors;
create policy najm_site_errors_sel on public.najm_site_errors for select using (najm_owns(project_id) or najm_member_edits(project_id) or najm_is_admin());

create table if not exists public.najm_site_vitals (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  at timestamptz not null default now(),
  lcp int, cls numeric, inp int, ttfb int, mobile boolean
);
create index if not exists najm_site_vitals_p on public.najm_site_vitals(project_id, at desc);
alter table public.najm_site_vitals enable row level security;
drop policy if exists najm_site_vitals_sel on public.najm_site_vitals;
create policy najm_site_vitals_sel on public.najm_site_vitals for select using (najm_owns(project_id) or najm_member_edits(project_id) or najm_is_admin());

-- Server: one report from a visitor's browser. A new kind of error tells the owner once.
create or replace function public.najm_health_save(p_secret text, p_slug text, p_kind text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare p najm_projects; h text; isnew boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return; end if;
  if p_kind = 'error' then
    h := md5(coalesce(p_data->>'msg', '') || '|' || coalesce(p_data->>'src', ''));
    if (select count(*) from najm_site_errors where project_id = p.id) >= 200 and not exists (select 1 from najm_site_errors where project_id = p.id and hash = h) then return; end if;
    insert into najm_site_errors(project_id, hash, message, source) values (p.id, h, left(coalesce(p_data->>'msg', ''), 300), left(p_data->>'src', 300))
      on conflict (project_id, hash) do update set count = najm_site_errors.count + 1, last_at = now()
      returning (xmax = 0) into isnew;
    if isnew then
      perform najm_notify(p.owner, 'site_error', left('خطأ جديد في ' || p.name, 120), left(coalesce(p_data->>'msg', ''), 300), '/p/' || p.id::text || '?tab=stats');
    end if;
  elsif p_kind = 'vitals' then
    insert into najm_site_vitals(project_id, lcp, cls, inp, ttfb, mobile)
    values (p.id, least(nullif(p_data->>'lcp', '')::int, 60000), least(nullif(p_data->>'cls', '')::numeric, 10), least(nullif(p_data->>'inp', '')::int, 60000), least(nullif(p_data->>'ttfb', '')::int, 60000), (p_data->>'m') = '1');
    delete from najm_site_vitals where project_id = p.id and at < now() - interval '30 days';
  end if;
exception when invalid_text_representation or numeric_value_out_of_range then return;
end $$;
revoke execute on function public.najm_health_save(text, text, text, jsonb) from public;
grant execute on function public.najm_health_save(text, text, text, jsonb) to anon, authenticated;

-- Owner or editor: the site's health over the last 7 days (75th percentile, as Google measures it).
create or replace function public.najm_site_health(p_project uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_member_edits(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'samples', (select count(*) from najm_site_vitals where project_id = p_project and at > now() - interval '7 days'),
    'lcp', (select percentile_cont(0.75) within group (order by lcp) from najm_site_vitals where project_id = p_project and at > now() - interval '7 days' and lcp is not null),
    'cls', (select percentile_cont(0.75) within group (order by cls) from najm_site_vitals where project_id = p_project and at > now() - interval '7 days' and cls is not null),
    'inp', (select percentile_cont(0.75) within group (order by inp) from najm_site_vitals where project_id = p_project and at > now() - interval '7 days' and inp is not null),
    'ttfb', (select percentile_cont(0.75) within group (order by ttfb) from najm_site_vitals where project_id = p_project and at > now() - interval '7 days' and ttfb is not null),
    'mobile', (select round(100.0 * count(*) filter (where mobile) / nullif(count(*), 0)) from najm_site_vitals where project_id = p_project and at > now() - interval '7 days'),
    'errors', coalesce((select jsonb_agg(jsonb_build_object('message', message, 'source', source, 'count', count, 'last_at', last_at) order by last_at desc)
      from (select * from najm_site_errors where project_id = p_project order by last_at desc limit 20) e), '[]'::jsonb));
end $$;
revoke execute on function public.najm_site_health(uuid) from public, anon;
grant execute on function public.najm_site_health(uuid) to authenticated;

-- Admin: activation funnel, weekly signup cohorts still active, stars spent per feature, and broken published sites.
create or replace function public.najm_admin_insights(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ws timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366));
begin
  if not najm_admin_can(array['finance']) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'funnel', (select jsonb_build_object(
      'signed_up', count(*),
      'built', count(*) filter (where exists (select 1 from najm_projects x where x.owner = f.id and x.html is not null)),
      'published', count(*) filter (where exists (select 1 from najm_projects x where x.owner = f.id and x.published)),
      'paying', count(*) filter (where f.plan is not null and f.plan <> 'free' and (f.plan_expires_at is null or f.plan_expires_at > now())))
      from najm_profiles f where f.created_at > ws),
    'cohorts', coalesce((select jsonb_agg(c order by c->>'week') from (select jsonb_build_object('week', to_char(date_trunc('week', created_at), 'YYYY-MM-DD'), 'users', count(*),
      'active_after_7d', count(*) filter (where last_seen_at > created_at + interval '7 days')) c
      from najm_profiles where created_at > now() - interval '10 weeks' group by date_trunc('week', created_at)) q), '[]'::jsonb),
    'features', coalesce((select jsonb_agg(x order by (x->>'stars')::int desc) from (select jsonb_build_object('feature', split_part(reason, ' ', 1), 'stars', sum(-delta), 'uses', count(*)) x
      from najm_credit_log where delta < 0 and created_at > ws group by split_part(reason, ' ', 1)) q), '[]'::jsonb),
    'site_errors', coalesce((select jsonb_agg(x) from (select jsonb_build_object('project', p.name, 'slug', p.slug, 'errors', sum(e.count), 'kinds', count(*)) x
      from najm_site_errors e join najm_projects p on p.id = e.project_id where e.last_at > ws group by p.name, p.slug order by sum(e.count) desc limit 10) q), '[]'::jsonb)
  );
end $$;
revoke execute on function public.najm_admin_insights(int) from public, anon;
grant execute on function public.najm_admin_insights(int) to authenticated;
