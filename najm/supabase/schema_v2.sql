-- Najm v2: memory, model choice, events (orders/bookings/reviews), content, reports, system DB, cron
create extension if not exists pgcrypto with schema extensions;

alter table public.najm_projects add column if not exists memory jsonb not null default '{}'::jsonb;
alter table public.najm_projects add column if not exists model text not null default 'auto';
alter table public.najm_projects add column if not exists report_enabled boolean not null default true;
alter table public.najm_projects add column if not exists system_pin_hash text;

create policy najm_messages_del on public.najm_messages for delete using (owner = auth.uid());

-- Events captured from published sites (orders, bookings, reviews, contact, whatsapp clicks)
create table if not exists public.najm_events (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  type text not null,
  data jsonb not null default '{}'::jsonb,
  total numeric,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create index if not exists najm_events_project on public.najm_events(project_id, created_at desc);
alter table public.najm_events enable row level security;
create policy najm_events_sel on public.najm_events for select using (owner = auth.uid() or najm_is_admin());
create policy najm_events_upd on public.najm_events for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy najm_events_del on public.najm_events for delete using (owner = auth.uid());

-- Anonymous visitors of a published site record an event through this function only
create or replace function public.najm_track(p_slug text, p_type text, p_data jsonb, p_total numeric default null)
returns void language plpgsql security definer set search_path=public as $$
declare p najm_projects; recent int;
begin
  if p_type not in ('order','booking','review','contact','whatsapp','visit') then raise exception 'bad type'; end if;
  if pg_column_size(p_data) > 8000 then raise exception 'too large'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null then return; end if;
  select count(*) into recent from najm_events where project_id = p.id and created_at > now() - interval '1 minute';
  if recent > 60 then return; end if; -- crude flood guard
  insert into najm_events(project_id, owner, type, data, total) values (p.id, p.owner, p_type, coalesce(p_data,'{}'::jsonb), p_total);
end $$;
grant execute on function public.najm_track(text,text,jsonb,numeric) to anon, authenticated;

-- Public info for the site's AI assistant (memory + business name), published sites only
create or replace function public.najm_site_brain(p_slug text)
returns table(project_id uuid, name text, memory jsonb, kind text, html text) language sql stable security definer set search_path=public as $$
  select id, name, memory, kind, html from najm_projects where slug = lower(p_slug) and published
$$;
grant execute on function public.najm_site_brain(text) to anon, authenticated;

-- Generated marketing content
create table if not exists public.najm_content (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  kind text not null, content jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.najm_content enable row level security;
create policy najm_content_all on public.najm_content for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Daily / weekly reports
create table if not exists public.najm_reports (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  period text not null default 'day',
  body text not null, stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.najm_reports enable row level security;
create policy najm_reports_sel on public.najm_reports for select using (owner = auth.uid() or najm_is_admin());
create policy najm_reports_ins on public.najm_reports for insert with check (owner = auth.uid());

-- Records for generated management systems (orders, customers, stock, staff...)
create table if not exists public.najm_records (
  id bigserial primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  collection text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists najm_records_col on public.najm_records(project_id, collection, id desc);
alter table public.najm_records enable row level security;
create policy najm_records_owner on public.najm_records for all
  using (exists(select 1 from najm_projects p where p.id = project_id and p.owner = auth.uid()))
  with check (exists(select 1 from najm_projects p where p.id = project_id and p.owner = auth.uid()));

create or replace function public.najm_set_pin(p_project uuid, p_pin text) returns void
language plpgsql security definer set search_path=public, extensions as $$
begin
  if length(coalesce(p_pin,'')) < 4 then raise exception 'pin too short'; end if;
  update najm_projects set system_pin_hash = crypt(p_pin, gen_salt('bf')) where id = p_project and owner = auth.uid();
end $$;

create or replace function public.najm_db(p_slug text, p_pin text, p_op text, p_collection text, p_id bigint default null, p_data jsonb default null)
returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare p najm_projects; r jsonb;
begin
  select * into p from najm_projects where slug = lower(p_slug) and published;
  if p.id is null or p.system_pin_hash is null or crypt(coalesce(p_pin,''), p.system_pin_hash) <> p.system_pin_hash then
    raise exception 'unauthorized';
  end if;
  if p_op = 'check' then return '{"ok":true}'::jsonb; end if;
  if p_collection !~ '^[a-z0-9_]{1,40}$' then raise exception 'bad collection'; end if;
  if p_data is not null and pg_column_size(p_data) > 20000 then raise exception 'too large'; end if;
  if p_op = 'list' then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data,'created_at',created_at) order by id desc),'[]'::jsonb) into r
      from (select * from najm_records where project_id = p.id and collection = p_collection order by id desc limit 1000) x;
    return r;
  elsif p_op = 'add' then
    insert into najm_records(project_id, collection, data) values (p.id, p_collection, coalesce(p_data,'{}'::jsonb)) returning jsonb_build_object('id',id,'data',data,'created_at',created_at) into r;
    return r;
  elsif p_op = 'update' then
    update najm_records set data = coalesce(p_data,'{}'::jsonb), updated_at = now() where id = p_id and project_id = p.id and collection = p_collection
      returning jsonb_build_object('id',id,'data',data,'created_at',created_at) into r;
    return r;
  elsif p_op = 'remove' then
    delete from najm_records where id = p_id and project_id = p.id and collection = p_collection;
    return '{"ok":true}'::jsonb;
  end if;
  raise exception 'bad op';
end $$;
grant execute on function public.najm_db(text,text,text,text,bigint,jsonb) to anon, authenticated;

-- Cron: a secret stored server-side; the nightly job reads yesterday's events per project through it
create table if not exists public.najm_settings (key text primary key, value text not null);
alter table public.najm_settings enable row level security; -- no policies: only security definer functions read it
insert into public.najm_settings(key, value) values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex')) on conflict do nothing;

create or replace function public.najm_cron_digest(p_secret text, p_hours int default 24)
returns table(project_id uuid, owner uuid, name text, memory jsonb, phone text, events jsonb) language plpgsql security definer set search_path=public as $$
begin
  if p_secret is null or p_secret <> (select value from najm_settings where key = 'cron_secret') then raise exception 'unauthorized'; end if;
  return query
    select p.id, p.owner, p.name, p.memory, pr.phone,
      coalesce((select jsonb_agg(jsonb_build_object('type',e.type,'data',e.data,'total',e.total,'at',e.created_at) order by e.id)
        from najm_events e where e.project_id = p.id and e.created_at > now() - make_interval(hours => p_hours)), '[]'::jsonb)
    from najm_projects p join najm_profiles pr on pr.id = p.owner
    where p.published and p.report_enabled;
end $$;

create or replace function public.najm_cron_save(p_secret text, p_project uuid, p_body text, p_stats jsonb, p_period text default 'day')
returns void language plpgsql security definer set search_path=public as $$
begin
  if p_secret is null or p_secret <> (select value from najm_settings where key = 'cron_secret') then raise exception 'unauthorized'; end if;
  insert into najm_reports(project_id, owner, period, body, stats) select id, owner, p_period, p_body, p_stats from najm_projects where id = p_project;
end $$;
