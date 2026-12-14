-- v80 (14 Dec 2026): template gallery ratings and licences (backlog 197, 199).
-- Licence: every template sent to the gallery carries a licence the author picks, and the author confirms they hold
-- the rights to the design and its pictures. Ratings: only someone who actually started a project from a template
-- can rate it (1 to 5 stars), once, changeable; the author cannot rate their own. Stars are public as an average;
-- the optional comment goes to the author and the Najm team only, so it needs no public moderation.

alter table public.najm_gallery add column if not exists license text not null default 'commercial';
alter table public.najm_gallery drop constraint if exists najm_gallery_license_check;
alter table public.najm_gallery add constraint najm_gallery_license_check check (license in ('commercial', 'personal'));
alter table public.najm_gallery add column if not exists rights_at timestamptz;

-- Who started a project from which template (the proof of use behind a rating).
create table if not exists public.najm_gallery_uses (
  id bigint generated always as identity primary key,
  gallery_id bigint not null references public.najm_gallery(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.najm_projects(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists najm_gallery_uses_gu on public.najm_gallery_uses(gallery_id, user_id);
alter table public.najm_gallery_uses enable row level security;
drop policy if exists najm_gallery_uses_sel on public.najm_gallery_uses;
create policy najm_gallery_uses_sel on public.najm_gallery_uses for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.najm_gallery_uses from anon, authenticated;

create table if not exists public.najm_gallery_ratings (
  gallery_id bigint not null references public.najm_gallery(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  comment text check (comment is null or length(comment) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (gallery_id, user_id)
);
alter table public.najm_gallery_ratings enable row level security;
drop policy if exists najm_gallery_ratings_sel on public.najm_gallery_ratings;
create policy najm_gallery_ratings_sel on public.najm_gallery_ratings for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.najm_gallery_ratings from anon, authenticated;

-- The old submit (no licence) now refuses, so nothing reaches the gallery without one.
create or replace function public.najm_gallery_submit(p_project uuid, p_title text, p_desc text, p_cat text) returns bigint
language plpgsql security definer set search_path = public as $$
begin raise exception 'LICENSE_REQUIRED'; end $$;

create or replace function public.najm_gallery_submit(p_project uuid, p_title text, p_desc text, p_cat text, p_license text, p_rights boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare pr najm_projects; pf najm_profiles; v bigint;
begin
  select * into pr from najm_projects where id = p_project and owner = auth.uid() and html is not null and archived_at is null;
  if pr.id is null then raise exception 'NOT_FOUND'; end if;
  select * into pf from najm_profiles where id = auth.uid();
  if not (coalesce(pf.is_admin, false) or (pf.plan <> 'free' and pf.plan_expires_at > now())) then raise exception 'PLAN_REQUIRED'; end if;
  if length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'TITLE'; end if;
  if coalesce(p_license, '') not in ('commercial', 'personal') then raise exception 'LICENSE_REQUIRED'; end if;
  if p_rights is not true then raise exception 'RIGHTS_REQUIRED'; end if;
  if (select count(*) from najm_gallery where owner = auth.uid() and status <> 'hidden') >= 10 then raise exception 'LIMIT'; end if;
  if length(pr.html) > 600000 then raise exception 'TOO_BIG'; end if;
  insert into najm_gallery(project_id, owner, title, description, category, kind, html, license, rights_at)
  values (pr.id, auth.uid(), left(btrim(p_title), 80), left(btrim(coalesce(p_desc, '')), 400), case when p_cat in ('food', 'health', 'beauty', 'shop', 'services', 'education', 'realestate') then p_cat else 'other' end, pr.kind, pr.html, p_license, now())
  returning id into v;
  perform najm_notify(id, 'admin', 'قالب جديد للمراجعة', left(btrim(p_title), 100), '/admin?tab=projects') from najm_profiles where is_admin;
  return v;
end $$;
revoke all on function public.najm_gallery_submit(uuid, text, text, text) from public, anon;
grant execute on function public.najm_gallery_submit(uuid, text, text, text) to authenticated;
revoke all on function public.najm_gallery_submit(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.najm_gallery_submit(uuid, text, text, text, text, boolean) to authenticated;

-- The author may change the licence of a template that is not withdrawn; it affects people who start from it later.
create or replace function public.najm_gallery_set_license(p_id bigint, p_license text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_license, '') not in ('commercial', 'personal') then raise exception 'LICENSE_REQUIRED'; end if;
  update najm_gallery set license = p_license where id = p_id and owner = auth.uid() and status <> 'hidden';
  return found;
end $$;
revoke all on function public.najm_gallery_set_license(bigint, text) from public, anon;
grant execute on function public.najm_gallery_set_license(bigint, text) to authenticated;

-- Starting a project now records the use, which is what lets the user rate the template.
create or replace function public.najm_gallery_use(p_id bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare g najm_gallery; v uuid;
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  select * into g from najm_gallery where id = p_id and status = 'live';
  if g.id is null then raise exception 'NOT_FOUND'; end if;
  if g.price > 0 and g.owner <> auth.uid() and not exists (select 1 from najm_gallery_sales where gallery_id = g.id and buyer = auth.uid()) then raise exception 'PAY_REQUIRED'; end if;
  insert into najm_projects(owner, name, kind, html, prompt) values (auth.uid(), left(g.title, 80), g.kind, g.html, 'بدأ من قالب «' || g.title || '» في معرض نجم') returning id into v;
  update najm_gallery set uses = uses + 1 where id = g.id;
  insert into najm_gallery_uses(gallery_id, user_id, project_id) values (g.id, auth.uid(), v);
  return v;
end $$;
revoke all on function public.najm_gallery_use(bigint) from public, anon;
grant execute on function public.najm_gallery_use(bigint) to authenticated;

create or replace function public.najm_gallery_rate(p_id bigint, p_stars int, p_comment text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g najm_gallery; c text := nullif(left(btrim(coalesce(p_comment, '')), 300), '');
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'BAD_STARS'; end if;
  select * into g from najm_gallery where id = p_id and status = 'live';
  if g.id is null then raise exception 'NOT_FOUND'; end if;
  if g.owner = auth.uid() then raise exception 'OWN'; end if;
  if not exists (select 1 from najm_gallery_uses where gallery_id = g.id and user_id = auth.uid()) then raise exception 'USE_FIRST'; end if;
  insert into najm_gallery_ratings(gallery_id, user_id, stars, comment) values (g.id, auth.uid(), p_stars, c)
  on conflict (gallery_id, user_id) do update set stars = excluded.stars, comment = excluded.comment, updated_at = now();
  if c is not null then
    perform najm_notify(g.owner, 'info', 'تقييم جديد لقالبك', left('«' || g.title || '»: ' || p_stars || '/5 · ' || c, 200), '/templates');
  end if;
  return (select jsonb_build_object('rating', round(avg(stars)::numeric, 1), 'ratings', count(*)) from najm_gallery_ratings where gallery_id = g.id);
end $$;
revoke all on function public.najm_gallery_rate(bigint, int, text) from public, anon;
grant execute on function public.najm_gallery_rate(bigint, int, text) to authenticated;

create or replace function public.najm_gallery_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'description', g.description, 'category', g.category, 'kind', g.kind, 'uses', g.uses,
    'by', coalesce(nullif(split_part(f.full_name, ' ', 1), ''), 'نجم'), 'price', g.price, 'license', g.license,
    'owned', g.price = 0 or g.owner = auth.uid() or exists (select 1 from najm_gallery_sales s where s.gallery_id = g.id and s.buyer = auth.uid()),
    'rating', r.av, 'ratings', coalesce(r.n, 0),
    'my_stars', (select stars from najm_gallery_ratings x where x.gallery_id = g.id and x.user_id = auth.uid()),
    'can_rate', auth.uid() is not null and g.owner <> auth.uid() and exists (select 1 from najm_gallery_uses u where u.gallery_id = g.id and u.user_id = auth.uid()))
    order by g.uses desc, g.id desc), '[]'::jsonb)
  from najm_gallery g left join najm_profiles f on f.id = g.owner
  left join lateral (select round(avg(stars)::numeric, 1) as av, count(*) as n from najm_gallery_ratings x where x.gallery_id = g.id) r on true
  where g.status = 'live'
$$;
grant execute on function public.najm_gallery_list() to anon, authenticated;

create or replace function public.najm_gallery_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'status', g.status, 'price', g.price, 'uses', g.uses, 'note', g.note, 'license', g.license,
    'sales', (select count(*) from najm_gallery_sales s where s.gallery_id = g.id),
    'earned', (select coalesce(sum(seller_share), 0) from najm_gallery_sales s where s.gallery_id = g.id),
    'rating', (select round(avg(stars)::numeric, 1) from najm_gallery_ratings x where x.gallery_id = g.id),
    'ratings', (select count(*) from najm_gallery_ratings x where x.gallery_id = g.id),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('stars', c.stars, 'comment', c.comment, 'at', c.updated_at) order by c.updated_at desc), '[]'::jsonb)
      from (select * from najm_gallery_ratings x where x.gallery_id = g.id and x.comment is not null order by updated_at desc limit 5) c)) order by g.id desc), '[]'::jsonb)
  from najm_gallery g where g.owner = auth.uid()
$$;
revoke all on function public.najm_gallery_mine() from public, anon;
grant execute on function public.najm_gallery_mine() to authenticated;

create or replace function public.najm_admin_gallery_queue() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when najm_admin_can(array['support']) then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'description', description, 'category', category, 'status', status, 'uses', uses, 'created_at', created_at,
      'license', license, 'rights_at', rights_at,
      'rating', (select round(avg(stars)::numeric, 1) from najm_gallery_ratings x where x.gallery_id = q.id),
      'ratings', (select count(*) from najm_gallery_ratings x where x.gallery_id = q.id)) order by (status = 'pending') desc, id desc)
    from (select * from najm_gallery order by id desc limit 100) q), '[]'::jsonb) end
$$;
revoke all on function public.najm_admin_gallery_queue() from public, anon;
grant execute on function public.najm_admin_gallery_queue() to authenticated;
