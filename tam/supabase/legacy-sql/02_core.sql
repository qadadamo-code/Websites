create or replace function tam_uid(p_token text) returns uuid language plpgsql security definer set search_path=public, extensions as $$
declare u uuid; b boolean;
begin
  select s.user_id, us.blocked into u, b from tam_sessions s join tam_users us on us.id=s.user_id
   where s.token=p_token and s.expires_at>now();
  if u is null then raise exception 'AUTH'; end if;
  if b then raise exception 'BLOCKED'; end if;
  return u;
end $$;

create or replace function tam_set(p_key text) returns jsonb language sql stable security definer set search_path=public, extensions as $$
  select value from tam_settings where key=p_key $$;

create or replace function tam_norm_phone(p text) returns text language sql immutable as $$
  select regexp_replace(translate(coalesce(p,''),'٠١٢٣٤٥٦٧٨٩','0123456789'),'[^0-9]','','g') $$;

create or replace function tam_new_session(p_uid uuid) returns text language plpgsql security definer set search_path=public, extensions as $$
declare t text := encode(gen_random_bytes(24),'hex');
begin insert into tam_sessions(token,user_id) values (t,p_uid); return t; end $$;

create or replace function tam_register(p_phone text, p_name text, p_pass text, p_role text default 'customer') returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare ph text := tam_norm_phone(p_phone); u uuid; r text := case when p_role='pro' then 'pro' else 'customer' end;
begin
  if length(ph) < 10 then raise exception 'PHONE'; end if;
  if length(coalesce(p_pass,'')) < 6 then raise exception 'PASS'; end if;
  if length(trim(coalesce(p_name,''))) < 2 then raise exception 'NAME'; end if;
  if exists(select 1 from tam_users where phone=ph) then raise exception 'EXISTS'; end if;
  insert into tam_users(phone,name,pass_hash,role) values (ph,trim(p_name),crypt(p_pass,gen_salt('bf')),r) returning id into u;
  if r='pro' then insert into tam_pros(user_id) values (u); end if;
  return jsonb_build_object('token',tam_new_session(u));
end $$;

create or replace function tam_login(p_phone text, p_pass text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare ph text := tam_norm_phone(p_phone); u tam_users;
begin
  select * into u from tam_users where phone=ph;
  if u.id is null or u.pass_hash <> crypt(p_pass,u.pass_hash) then raise exception 'LOGIN'; end if;
  if u.blocked then raise exception 'BLOCKED'; end if;
  return jsonb_build_object('token',tam_new_session(u.id));
end $$;

create or replace function tam_logout(p_token text) returns void language sql security definer set search_path=public, extensions as $$
  delete from tam_sessions where token=p_token $$;

create or replace function tam_pro_json(p_uid uuid) returns jsonb language sql stable security definer set search_path=public, extensions as $$
  select jsonb_build_object('id',u.id,'name',u.name,'photo',p.photo,'trades',p.trades,'years',p.years,'bio',p.bio,'kind',p.kind,
    'rating',case when u.rating_n>0 then round(u.rating_sum::numeric/u.rating_n,1) else null end,'rating_n',u.rating_n,
    'jobs',p.jobs_done,'portfolio',p.portfolio,'verified',p.status='approved',
    'level',case when p.jobs_done>=60 and u.rating_n>0 and u.rating_sum::numeric/u.rating_n>=4.7 then 'gold'
                 when p.jobs_done>=20 and u.rating_n>0 and u.rating_sum::numeric/u.rating_n>=4.5 then 'silver' else 'bronze' end,
    'since',u.created_at)
  from tam_users u left join tam_pros p on p.user_id=u.id where u.id=p_uid $$;

create or replace function tam_me(p_token text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare u tam_users; uid uuid := tam_uid(p_token); res jsonb;
begin
  select * into u from tam_users where id=uid;
  res := jsonb_build_object('id',u.id,'name',u.name,'phone',u.phone,'role',u.role,'city',u.city,'lang',u.lang,
    'rating',case when u.rating_n>0 then round(u.rating_sum::numeric/u.rating_n,1) else null end);
  if u.role in ('pro','admin') and exists(select 1 from tam_pros where user_id=uid) then
    res := res || jsonb_build_object('pro',(select to_jsonb(p) - 'lat' - 'lng' from tam_pros p where p.user_id=uid)
      || jsonb_build_object('docs',(select coalesce(jsonb_agg(kind),'[]') from tam_docs where user_id=uid),
                            'neg_limit',tam_set('neg_limit')));
  end if;
  return res;
end $$;

create or replace function tam_update_me(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin
  update tam_users set name=coalesce(nullif(trim(p->>'name'),''),name), city=coalesce(p->>'city',city), lang=coalesce(p->>'lang',lang) where id=uid;
  if p ? 'new_pass' and length(p->>'new_pass')>=6 then update tam_users set pass_hash=crypt(p->>'new_pass',gen_salt('bf')) where id=uid; end if;
  return tam_me(p_token);
end $$;

-- craftsman profile + documents
create or replace function tam_pro_save(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin
  insert into tam_pros(user_id) values (uid) on conflict do nothing;
  update tam_users set role = case when role='admin' then role else 'pro' end where id=uid;
  update tam_pros set
    trades = coalesce((select array_agg(x) from jsonb_array_elements_text(p->'trades') x where x in (select id from tam_trades)), trades),
    bio = coalesce(p->>'bio',bio), years = coalesce((p->>'years')::int,years), kind=coalesce(p->>'kind',kind),
    photo = coalesce(p->>'photo',photo), areas=coalesce(p->>'areas',areas),
    portfolio = coalesce((select array_agg(x) from jsonb_array_elements_text(p->'portfolio') x), portfolio)
  where user_id=uid;
  return tam_me(p_token);
end $$;

create or replace function tam_pro_doc(p_token text, p_kind text, p_data text) returns void language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin
  if p_kind not in ('id_front','id_back','selfie','record','license') then raise exception 'KIND'; end if;
  if length(p_data) > 1500000 then raise exception 'BIG'; end if;
  delete from tam_docs where user_id=uid and kind=p_kind;
  insert into tam_docs(user_id,kind,data) values (uid,p_kind,p_data);
end $$;

create or replace function tam_pro_submit(p_token text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); pr tam_pros;
begin
  select * into pr from tam_pros where user_id=uid;
  if pr.user_id is null or coalesce(array_length(pr.trades,1),0)=0 then raise exception 'TRADES'; end if;
  if (select count(*) from tam_docs where user_id=uid and kind in ('id_front','id_back','selfie'))<3 then raise exception 'DOCS'; end if;
  update tam_pros set status='pending', submitted_at=now() where user_id=uid and status in ('draft','rejected');
  return tam_me(p_token);
end $$;

create or replace function tam_pro_online(p_token text, p_on boolean, p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); pr tam_pros;
begin
  select * into pr from tam_pros where user_id=uid;
  if p_on and pr.status<>'approved' then raise exception 'NOT_APPROVED'; end if;
  if p_on and pr.balance < -(tam_set('neg_limit')::text)::numeric then raise exception 'BALANCE'; end if;
  update tam_pros set online=p_on, lat=coalesce(p_lat,lat), lng=coalesce(p_lng,lng), loc_at=case when p_lat is not null then now() else loc_at end where user_id=uid;
  return jsonb_build_object('online',p_on);
end $$;

create or replace function tam_pro_loc(p_token text, p_lat double precision, p_lng double precision) returns void
language sql security definer set search_path=public, extensions as $$
  update tam_pros set lat=p_lat,lng=p_lng,loc_at=now() where user_id=tam_uid(p_token) $$;

create or replace function tam_km(a_lat double precision,a_lng double precision,b_lat double precision,b_lng double precision) returns double precision
language sql immutable as $$
  select case when a_lat is null or b_lat is null then null else
   6371*2*asin(sqrt(power(sin(radians(b_lat-a_lat)/2),2)+cos(radians(a_lat))*cos(radians(b_lat))*power(sin(radians(b_lng-a_lng)/2),2))) end $$;
