-- v46 (11 Dec 2026): heatmaps. A published site's visitors send where they clicked (x as a share of the page width,
-- y in pixels from the top) and how far they scrolled, with no personal data. Kept 30 days. Owners and editors see
-- the points over the page itself, per page and per phone or computer.

create table if not exists public.najm_heat (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  path text not null default '/',
  mobile boolean not null default false,
  clicks jsonb not null default '[]'::jsonb,
  depth smallint check (depth between 0 and 100),
  at timestamptz not null default now()
);
create index if not exists najm_heat_project on public.najm_heat(project_id, at desc);
alter table public.najm_heat enable row level security;
drop policy if exists najm_heat_sel on public.najm_heat;
create policy najm_heat_sel on public.najm_heat for select using (najm_owns(project_id) or najm_member_edits(project_id) or najm_is_admin());

-- Server: one visit's clicks (up to 40 pairs) and its deepest scroll. Old rows of the site are trimmed as it goes.
create or replace function public.najm_heat_save(p_secret text, p_slug text, p_path text, p_mobile boolean, p_clicks jsonb, p_depth int) returns void
language plpgsql security definer set search_path = public as $$
declare p najm_projects; c jsonb := '[]'::jsonb; e jsonb; n int := 0;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into p from najm_projects where slug = lower(p_slug) and published and archived_at is null;
  if p.id is null then return; end if;
  for e in select * from jsonb_array_elements(case when jsonb_typeof(p_clicks) = 'array' then p_clicks else '[]'::jsonb end) loop
    exit when n >= 40;
    if jsonb_typeof(e) = 'array' and jsonb_array_length(e) = 2 and (e->>0)::int between 0 and 1000 and (e->>1)::int between 0 and 40000 then
      c := c || jsonb_build_array(jsonb_build_array((e->>0)::int, (e->>1)::int)); n := n + 1;
    end if;
  end loop;
  if n = 0 and p_depth is null then return; end if;
  insert into najm_heat(project_id, path, mobile, clicks, depth) values (p.id, left(coalesce(nullif(p_path, ''), '/'), 120), coalesce(p_mobile, false), c, case when p_depth between 0 and 100 then p_depth end);
  if random() < 0.02 then delete from najm_heat where project_id = p.id and at < now() - interval '30 days'; end if;
exception when invalid_text_representation or numeric_value_out_of_range then return;
end $$;
revoke execute on function public.najm_heat_save(text, text, text, boolean, jsonb, int) from public;
grant execute on function public.najm_heat_save(text, text, text, boolean, jsonb, int) to anon, authenticated;

-- Owner or editor: the pages with data, the click points of one page and device (latest 6,000), and scroll depth.
create or replace function public.najm_heat_report(p_project uuid, p_path text, p_mobile boolean, p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(coalesce(p_days, 30), 1), 30);
begin
  if auth.uid() is null or not (najm_owns(p_project) or najm_member_edits(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'pages', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'visits', n) order by n desc) from (select path, count(*) n from najm_heat where project_id = p_project and at > now() - make_interval(days => d) group by path order by count(*) desc limit 30) x), '[]'::jsonb),
    'visits', (select count(*) from najm_heat where project_id = p_project and path = p_path and mobile = p_mobile and at > now() - make_interval(days => d)),
    'points', coalesce((select jsonb_agg(pt) from (select pt from najm_heat h, jsonb_array_elements(h.clicks) pt where h.project_id = p_project and h.path = p_path and h.mobile = p_mobile and h.at > now() - make_interval(days => d) order by h.id desc limit 6000) y), '[]'::jsonb),
    'depth', coalesce((select jsonb_agg(jsonb_build_object('at', b * 10, 'share', round(100.0 * cnt / nullif(tot, 0)))) from (
      select b, (select count(*) from najm_heat where project_id = p_project and path = p_path and mobile = p_mobile and depth is not null and depth >= b * 10 and at > now() - make_interval(days => d)) cnt,
        (select count(*) from najm_heat where project_id = p_project and path = p_path and mobile = p_mobile and depth is not null and at > now() - make_interval(days => d)) tot
      from generate_series(1, 10) b) z), '[]'::jsonb));
end $$;
revoke execute on function public.najm_heat_report(uuid, text, boolean, int) from public, anon;
grant execute on function public.najm_heat_report(uuid, text, boolean, int) to authenticated;
