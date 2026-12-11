-- v48 (11 Dec 2026): the visual data map and a check of what a field change would do before it is saved.
-- 1) najm_collections.pos: where each table sits on the map ({x, y}), shared by everyone who edits the project.
-- 2) najm_collection_check(project, table, fields): for a proposed list of fields, how many existing rows would
--    break each rule (required, type, choices, links, no duplicates). Read only; nothing is changed.
-- Additive only.

alter table public.najm_collections add column if not exists pos jsonb;

create or replace function public.najm_collection_check(p_project uuid, p_name text, p_fields jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f jsonb; k text; typ text; n int; total int; res jsonb := '[]'::jsonb; opts jsonb; refc text;
begin
  if not (najm_owns(p_project) or najm_member_edits(p_project) or najm_is_admin()) then raise exception 'forbidden'; end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) > 60 then raise exception 'bad_fields'; end if;
  select count(*) into total from najm_records where project_id = p_project and collection = p_name;
  for f in select value from jsonb_array_elements(p_fields) loop
    k := f->>'key'; typ := coalesce(f->>'type', 'text');
    if k is null or k = '' then continue; end if;
    if coalesce((f->>'required')::boolean, false) then
      select count(*) into n from najm_records where project_id = p_project and collection = p_name and nullif(btrim(coalesce(data->>k, '')), '') is null;
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'required', 'count', n); end if;
    end if;
    if typ in ('number', 'date', 'bool', 'email', 'phone', 'url') then
      select count(*) into n from najm_records r, lateral (select nullif(btrim(coalesce(r.data->>k, '')), '') v) x
      where r.project_id = p_project and r.collection = p_name and x.v is not null and (
        (typ = 'number' and x.v !~ '^-?[0-9]+(\.[0-9]+)?$') or
        (typ = 'date' and x.v !~ '^\d{4}-\d{2}-\d{2}') or
        (typ = 'bool' and lower(x.v) not in ('true', 'false', '1', '0', 'yes', 'no', 'نعم', 'لا')) or
        (typ = 'email' and x.v !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') or
        (typ = 'phone' and regexp_replace(x.v, '[^0-9]', '', 'g') !~ '^[0-9]{7,15}$') or
        (typ = 'url' and x.v !~* '^https?://'));
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', typ, 'count', n); end if;
    end if;
    opts := f->'options';
    if typ = 'select' and jsonb_typeof(opts) = 'array' and jsonb_array_length(opts) > 0 then
      select count(*) into n from najm_records r where r.project_id = p_project and r.collection = p_name
        and nullif(btrim(coalesce(r.data->>k, '')), '') is not null and not (opts ? btrim(r.data->>k));
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'option', 'count', n); end if;
    end if;
    refc := coalesce(f->>'ref', '');
    if typ = 'ref' and refc <> '' then
      select count(*) into n from najm_records r where r.project_id = p_project and r.collection = p_name
        and nullif(btrim(coalesce(r.data->>k, '')), '') is not null
        and not exists (select 1 from najm_records t where t.project_id = p_project and t.collection = refc and t.id::text = btrim(r.data->>k));
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'ref', 'count', n); end if;
    end if;
    if coalesce((f->>'unique')::boolean, false) then
      select coalesce(sum(c), 0) into n from (
        select count(*) c from najm_records where project_id = p_project and collection = p_name and nullif(btrim(coalesce(data->>k, '')), '') is not null
        group by lower(btrim(data->>k)) having count(*) > 1) d;
      if n > 0 then res := res || jsonb_build_object('key', k, 'reason', 'unique', 'count', n); end if;
    end if;
  end loop;
  return jsonb_build_object('total', total, 'problems', res);
end $$;
revoke execute on function public.najm_collection_check(uuid, text, jsonb) from public, anon;
grant execute on function public.najm_collection_check(uuid, text, jsonb) to authenticated;

-- 3) Live co-editing: the builder and the code editor join a private realtime channel "najm:project:<id>" to see
--    who else is working and to hear when someone's change lands. Only the owner, the project's members and Najm
--    admins may join or send on it.
create or replace function public.najm_rt_ok(p_topic text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare pid uuid;
begin
  if p_topic is null or p_topic !~ '^najm:project:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  pid := substr(p_topic, 14)::uuid;
  return najm_owns(pid) or najm_member_of(pid) or najm_is_admin();
end $$;
revoke execute on function public.najm_rt_ok(text) from public, anon;
grant execute on function public.najm_rt_ok(text) to authenticated;
drop policy if exists najm_rt_read on realtime.messages;
create policy najm_rt_read on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and public.najm_rt_ok((select realtime.topic())));
drop policy if exists najm_rt_write on realtime.messages;
create policy najm_rt_write on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and public.najm_rt_ok((select realtime.topic())));

-- 4) Paid templates: a creator may price a gallery template in stars (0 = free, up to 2000). A buyer pays once and
--    may then start projects from it as often as they like. The creator receives 70% of the price as stars, Najm
--    keeps 30%. Everything happens in one transaction, so a purchase is never half done.
alter table public.najm_gallery add column if not exists price int not null default 0;
alter table public.najm_gallery drop constraint if exists najm_gallery_price_check;
alter table public.najm_gallery add constraint najm_gallery_price_check check (price between 0 and 2000);

create table if not exists public.najm_gallery_sales (
  id bigint generated always as identity primary key,
  gallery_id bigint not null references public.najm_gallery(id) on delete cascade,
  buyer uuid not null references auth.users(id) on delete cascade,
  seller uuid not null references auth.users(id) on delete cascade,
  price int not null,
  seller_share int not null,
  created_at timestamptz not null default now(),
  unique (gallery_id, buyer)
);
create index if not exists najm_gallery_sales_seller on public.najm_gallery_sales(seller, id desc);
alter table public.najm_gallery_sales enable row level security;
drop policy if exists najm_gallery_sales_sel on public.najm_gallery_sales;
create policy najm_gallery_sales_sel on public.najm_gallery_sales for select to authenticated using (buyer = (select auth.uid()) or seller = (select auth.uid()));
revoke insert, update, delete on public.najm_gallery_sales from anon, authenticated;

create or replace function public.najm_gallery_set_price(p_id bigint, p_price int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_price is null or p_price < 0 or p_price > 2000 then raise exception 'BAD_PRICE'; end if;
  update najm_gallery set price = p_price where id = p_id and owner = auth.uid() and status <> 'hidden';
  return found;
end $$;
revoke all on function public.najm_gallery_set_price(bigint, int) from public, anon;
grant execute on function public.najm_gallery_set_price(bigint, int) to authenticated;

create or replace function public.najm_gallery_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'description', g.description, 'category', g.category, 'kind', g.kind, 'uses', g.uses,
    'by', coalesce(nullif(split_part(f.full_name, ' ', 1), ''), 'نجم'), 'price', g.price,
    'owned', g.price = 0 or g.owner = auth.uid() or exists (select 1 from najm_gallery_sales s where s.gallery_id = g.id and s.buyer = auth.uid()))
    order by g.uses desc, g.id desc), '[]'::jsonb)
  from najm_gallery g left join najm_profiles f on f.id = g.owner where g.status = 'live'
$$;
grant execute on function public.najm_gallery_list() to anon, authenticated;

create or replace function public.najm_gallery_buy(p_id bigint) returns int
language plpgsql security definer set search_path = public as $$
declare g najm_gallery; have int; share int;
begin
  if auth.uid() is null then raise exception 'AUTH'; end if;
  select * into g from najm_gallery where id = p_id and status = 'live';
  if g.id is null then raise exception 'NOT_FOUND'; end if;
  if g.price = 0 or g.owner = auth.uid() or exists (select 1 from najm_gallery_sales where gallery_id = g.id and buyer = auth.uid()) then
    return (select credits from najm_profiles where id = auth.uid());
  end if;
  select credits into have from najm_profiles where id = auth.uid() for update;
  if coalesce(have, 0) < g.price then raise exception 'NO_CREDITS'; end if;
  share := floor(g.price * 0.7);
  update najm_profiles set credits = credits - g.price where id = auth.uid() returning credits into have;
  insert into najm_credit_log(user_id, delta, reason) values (auth.uid(), -g.price, 'template ' || g.id);
  if share > 0 then
    update najm_profiles set credits = credits + share where id = g.owner;
    insert into najm_credit_log(user_id, delta, reason) values (g.owner, share, 'template sale ' || g.id);
    perform najm_notify(g.owner, 'info', 'بيع قالب في معرض نجم', left('«' || g.title || '»: +' || share || ' نجمة', 200), '/templates');
  end if;
  insert into najm_gallery_sales(gallery_id, buyer, seller, price, seller_share) values (g.id, auth.uid(), g.owner, g.price, share);
  return have;
end $$;
revoke all on function public.najm_gallery_buy(bigint) from public, anon;
grant execute on function public.najm_gallery_buy(bigint) to authenticated;

-- Starting a project from a priced template needs the purchase first.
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
  return v;
end $$;
revoke all on function public.najm_gallery_use(bigint) from public, anon;
grant execute on function public.najm_gallery_use(bigint) to authenticated;

-- A creator's own templates with price, status, sales and stars earned.
create or replace function public.najm_gallery_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'status', g.status, 'price', g.price, 'uses', g.uses, 'note', g.note,
    'sales', (select count(*) from najm_gallery_sales s where s.gallery_id = g.id),
    'earned', (select coalesce(sum(seller_share), 0) from najm_gallery_sales s where s.gallery_id = g.id)) order by g.id desc), '[]'::jsonb)
  from najm_gallery g where g.owner = auth.uid()
$$;
revoke all on function public.najm_gallery_mine() from public, anon;
grant execute on function public.najm_gallery_mine() to authenticated;
