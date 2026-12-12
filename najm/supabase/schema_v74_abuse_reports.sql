-- NAJM v74 (12 Dec 2026): abuse reports for published sites. Anyone can report a site made with Najm (phishing,
-- scams, malware, impersonation and so on) from /report; the team reviews reports in the admin console, can take
-- a site offline from there, and every decision is logged and told to the site's owner.

create table if not exists public.najm_abuse_reports (
  id bigint generated always as identity primary key,
  project_id uuid references public.najm_projects(id) on delete set null,
  slug text not null check (slug ~ '^[a-z0-9-]{1,64}$'),
  url text not null default '' check (length(url) <= 500),
  reason text not null check (reason in ('phishing','scam','malware','illegal','impersonation','copyright','spam','adult','other')),
  details text not null default '' check (length(details) <= 2000),
  email text not null default '' check (length(email) <= 200),
  ip_hash text not null default '',
  status text not null default 'new' check (status in ('new','reviewing','actioned','dismissed')),
  note text not null default '' check (length(note) <= 1000),
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists najm_abuse_reports_status on public.najm_abuse_reports(status, created_at desc);
create index if not exists najm_abuse_reports_ip on public.najm_abuse_reports(ip_hash, created_at desc);
alter table public.najm_abuse_reports enable row level security;
-- no policies: reports are written by the server and read through the admin functions below.

-- A report from the public page (server-side, secret-gated). At most 3 from one address a day and 300 a day in all.
create or replace function public.najm_abuse_report(p_secret text, p_slug text, p_url text, p_reason text, p_details text, p_email text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid; pname text; rid bigint; open_n int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select id, name into pid, pname from najm_projects where slug = lower(p_slug) limit 1;
  if pid is null then return jsonb_build_object('error', 'site'); end if;
  if (select count(*) from najm_abuse_reports where ip_hash = coalesce(p_ip, '') and p_ip <> '' and created_at > now() - interval '1 day') >= 3 then return jsonb_build_object('error', 'rate'); end if;
  if (select count(*) from najm_abuse_reports where created_at > now() - interval '1 day') >= 300 then return jsonb_build_object('error', 'rate'); end if;
  insert into najm_abuse_reports(project_id, slug, url, reason, details, email, ip_hash)
    values (pid, lower(p_slug), left(coalesce(p_url, ''), 500), p_reason, left(coalesce(p_details, ''), 2000), left(coalesce(p_email, ''), 200), left(coalesce(p_ip, ''), 16))
    returning id into rid;
  select count(*) into open_n from najm_abuse_reports where project_id = pid and status in ('new', 'reviewing');
  -- the team hears about the first open report on a site, and again when reports pile up
  if open_n = 1 or open_n in (5, 20) then
    perform najm_notify(p.id, 'incident', left('بلاغ إساءة: ' || coalesce(pname, p_slug), 120), 'السبب: ' || p_reason || ' · البلاغات المفتوحة على هذا الموقع: ' || open_n, '/admin?tab=abuse')
      from najm_profiles p where p.is_admin;
  end if;
  return jsonb_build_object('ok', true, 'id', rid);
end $$;
revoke all on function public.najm_abuse_report(text, text, text, text, text, text, text) from public;
grant execute on function public.najm_abuse_report(text, text, text, text, text, text, text) to anon, authenticated;

-- The admin list: owner and support.
create or replace function public.najm_admin_abuse(p_status text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_object_agg(status, n) from (select status, count(*) n from najm_abuse_reports group by status) c),
    'reports', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'slug', r.slug, 'url', r.url, 'reason', r.reason, 'details', r.details, 'email', r.email, 'status', r.status,
      'note', r.note, 'created_at', r.created_at, 'handled_at', r.handled_at,
      'project_id', r.project_id, 'project', p.name, 'published', coalesce(p.published, false), 'owner_email', u.email,
      'site_reports', (select count(*) from najm_abuse_reports x where x.project_id = r.project_id)) order by r.created_at desc)
      from (select * from najm_abuse_reports where p_status is null or p_status = '' or status = p_status order by created_at desc limit 200) r
      left join najm_projects p on p.id = r.project_id
      left join auth.users u on u.id = p.owner), '[]'::jsonb));
end $$;
revoke all on function public.najm_admin_abuse(text) from public, anon;
grant execute on function public.najm_admin_abuse(text) to authenticated;

-- A decision on a report. Taking the site offline unpublishes it (the owner can publish again after fixing it),
-- and closes the other open reports on the same site with the same decision.
create or replace function public.najm_admin_abuse_set(p_id bigint, p_status text, p_note text, p_unpublish boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare r najm_abuse_reports; ow uuid; pname text;
begin
  if not najm_admin_can(array['support']) then raise exception 'forbidden'; end if;
  if p_status not in ('reviewing', 'actioned', 'dismissed') then raise exception 'NAJM_INVALID:status'; end if;
  select * into r from najm_abuse_reports where id = p_id;
  if r.id is null then return false; end if;
  update najm_abuse_reports set status = p_status, note = left(coalesce(p_note, ''), 1000), handled_by = auth.uid(), handled_at = now() where id = p_id;
  if coalesce(p_unpublish, false) and r.project_id is not null then
    select owner, name into ow, pname from najm_projects where id = r.project_id;
    update najm_projects set published = false where id = r.project_id;
    update najm_abuse_reports set status = 'actioned', note = left('مع البلاغ #' || p_id || ': ' || coalesce(p_note, ''), 1000), handled_by = auth.uid(), handled_at = now()
      where project_id = r.project_id and status in ('new', 'reviewing') and id <> p_id;
    insert into najm_admin_log(action, target, detail) values ('abuse_unpublish', r.project_id::text, 'report #' || p_id || ' · ' || r.reason || coalesce(' · ' || nullif(p_note, ''), ''));
    if ow is not null then
      perform najm_notify(ow, 'incident', left('أُوقف نشر موقعك «' || coalesce(pname, r.slug) || '»', 120),
        'وصلنا بلاغ عن محتوى الموقع (' || r.reason || ') وراجعه فريق نجم، فأُوقف نشره. عدّل ما يلزم ثم تواصل مع الدعم قبل النشر مرة أخرى.', '/help');
    end if;
  else
    insert into najm_admin_log(action, target, detail) values ('abuse_' || p_status, coalesce(r.project_id::text, r.slug), 'report #' || p_id || coalesce(' · ' || nullif(p_note, ''), ''));
  end if;
  return true;
end $$;
revoke all on function public.najm_admin_abuse_set(bigint, text, text, boolean) from public, anon;
grant execute on function public.najm_admin_abuse_set(bigint, text, text, boolean) to authenticated;
