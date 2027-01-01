create or replace function tam_is_admin(p_uid uuid) returns boolean language sql stable security definer set search_path=public, extensions as $$
  select exists(select 1 from tam_users where id=p_uid and role='admin') $$;

create or replace function tam_commission_rate(p_pro uuid, p_trade text) returns numeric language sql stable security definer set search_path=public, extensions as $$
  select greatest(0.05, t.commission - case (tam_pro_json(p_pro)->>'level') when 'gold' then 0.02 when 'silver' then 0.01 else 0 end)
  from tam_trades t where t.id=p_trade $$;

create or replace function tam_order_create(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); tr tam_trades; oid uuid; v_price int := (p->>'offer_price')::int;
begin
  select * into tr from tam_trades where id=p->>'trade_id' and active;
  if tr.id is null then raise exception 'TRADE'; end if;
  if v_price is null or v_price < tr.min_price then raise exception 'MIN_PRICE:%', tr.min_price; end if;
  if (p->>'lat') is null then raise exception 'LOCATION'; end if;
  if (select count(*) from tam_orders where customer_id=uid and status in ('open','accepted','on_way','arrived','working','done'))>=5 then raise exception 'TOO_MANY'; end if;
  insert into tam_orders(customer_id,trade_id,title,description,media,voice,ai,lat,lng,address,when_at,urgent,offer_price)
  values (uid,tr.id,left(p->>'title',120),left(p->>'description',2000),
    coalesce((select array_agg(x) from (select x from jsonb_array_elements_text(coalesce(p->'media','[]')) x limit 8) q),'{}'),
    p->>'voice', p->'ai', (p->>'lat')::float8,(p->>'lng')::float8,left(p->>'address',300),
    nullif(p->>'when_at','')::timestamptz, coalesce((p->>'urgent')::boolean,false), v_price)
  returning id into oid;
  return jsonb_build_object('id',oid);
end $$;

create or replace function tam_order_get(p_token text, p_id uuid) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); o tam_orders; v_role text; pr tam_pros; res jsonb; adm boolean := tam_is_admin(uid);
begin
  select * into o from tam_orders where id=p_id;
  if o.id is null then raise exception 'NOT_FOUND'; end if;
  if o.status='open' and o.created_at < now() - interval '24 hours' then update tam_orders set status='expired' where id=o.id; o.status:='expired'; end if;
  select * into pr from tam_pros where user_id=uid;
  v_role := case when o.customer_id=uid then 'customer' when o.pro_id=uid then 'pro'
               when pr.status='approved' and o.status='open' and o.trade_id = any(pr.trades) then 'bidder'
               when adm then 'admin' else null end;
  if v_role is null then raise exception 'FORBIDDEN'; end if;
  res := jsonb_build_object('id',o.id,'code',o.code,'trade_id',o.trade_id,'title',o.title,'description',o.description,'media',o.media,'voice',o.voice,
    'ai',o.ai,'address',o.address,'lat',o.lat,'lng',o.lng,'when_at',o.when_at,'urgent',o.urgent,'offer_price',o.offer_price,'status',o.status,
    'final_price',o.final_price,'done_photo',o.done_photo,'created_at',o.created_at,'accepted_at',o.accepted_at,'arrived_at',o.arrived_at,
    'started_at',o.started_at,'done_at',o.done_at,'completed_at',o.completed_at,'warranty_until',o.warranty_until,'cancel_reason',o.cancel_reason,
    'visit_fee',o.visit_fee,'commission',case when v_role in ('pro','admin') then o.commission end,'my_role',v_role,
    'start_code',case when v_role in ('customer','admin') then o.start_code end,
    'customer',(select jsonb_build_object('id',u.id,'name',u.name,'rating',case when u.rating_n>0 then round(u.rating_sum::numeric/u.rating_n,1) end,'rating_n',u.rating_n)
                from tam_users u where u.id=o.customer_id),
    'trade',(select jsonb_build_object('id',t.id,'ar',t.name_ar,'en',t.name_en,'icon',t.icon,'min_price',t.min_price,'warranty_days',t.warranty_days) from tam_trades t where t.id=o.trade_id),
    'max_rounds',tam_set('max_rounds'));
  if v_role='bidder' then
    res := jsonb_set(res,'{lat}',to_jsonb(round(o.lat::numeric,2))) ; res := jsonb_set(res,'{lng}',to_jsonb(round(o.lng::numeric,2)));
    res := res || jsonb_build_object('distance_km',round(tam_km(pr.lat,pr.lng,o.lat,o.lng)::numeric,1));
  end if;
  res := res || jsonb_build_object('offers',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'price',f.price,'eta_min',f.eta_min,'parts_included',f.parts_included,
      'warranty_days',f.warranty_days,'note',f.note,'counter_price',f.counter_price,'status',f.status,'rounds',f.rounds,'created_at',f.created_at,
      'pro',tam_pro_json(f.pro_id),'distance_km',round(tam_km(p2.lat,p2.lng,o.lat,o.lng)::numeric,1)) order by f.price),'[]')
    from tam_offers f left join tam_pros p2 on p2.user_id=f.pro_id
    where f.order_id=o.id and (v_role in ('customer','admin') or f.pro_id=uid) and f.status not in ('withdrawn')));
  if o.pro_id is not null then
    res := res || jsonb_build_object('pro',tam_pro_json(o.pro_id) || coalesce((select jsonb_build_object('lat',p3.lat,'lng',p3.lng,'loc_at',p3.loc_at) from tam_pros p3 where p3.user_id=o.pro_id and o.status in ('accepted','on_way','arrived')),'{}'::jsonb));
  end if;
  if v_role in ('customer','pro','admin') then
    res := res || jsonb_build_object(
      'extras',(select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at),'[]') from tam_extras e where e.order_id=o.id),
      'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'mine',m.sender_id=uid,'sender',m.sender_id,'body',m.body,'media',m.media,'at',m.created_at) order by m.id),'[]') from tam_messages m where m.order_id=o.id),
      'reviews',(select coalesce(jsonb_agg(jsonb_build_object('from',r.from_id,'mine',r.from_id=uid,'stars',r.stars,'body',r.body)),'[]') from tam_reviews r where r.order_id=o.id),
      'dispute',(select to_jsonb(d) from tam_disputes d where d.order_id=o.id order by created_at desc limit 1));
  end if;
  return res;
end $$;

create or replace function tam_orders_mine(p_token text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin
  update tam_orders set status='expired' where customer_id=uid and status='open' and created_at < now()-interval '24 hours';
  return (select coalesce(jsonb_agg(x order by (x->>'created_at') desc),'[]') from (
    select jsonb_build_object('id',o.id,'code',o.code,'trade_id',o.trade_id,'title',o.title,'status',o.status,'offer_price',o.offer_price,
      'final_price',o.final_price,'media',o.media[1:1],'created_at',o.created_at,'as', case when o.customer_id=uid then 'customer' else 'pro' end,
      'offers_n',(select count(*) from tam_offers f where f.order_id=o.id and f.status in ('pending','countered','agreed')),
      'other',(select name from tam_users where id = case when o.customer_id=uid then o.pro_id else o.customer_id end)) x
    from tam_orders o where o.customer_id=uid or o.pro_id=uid order by o.created_at desc limit 100) q);
end $$;

create or replace function tam_feed(p_token text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); pr tam_pros; rad float8 := (tam_set('radius_km')::text)::float8;
begin
  select * into pr from tam_pros where user_id=uid;
  if pr.status<>'approved' then return '[]'; end if;
  return (select coalesce(jsonb_agg(x order by (x->>'created_at') desc),'[]') from (
    select jsonb_build_object('id',o.id,'code',o.code,'trade_id',o.trade_id,'title',o.title,'description',left(o.description,160),'media',o.media[1:3],
      'offer_price',o.offer_price,'urgent',o.urgent,'when_at',o.when_at,'created_at',o.created_at,'address',o.address,
      'distance_km',round(tam_km(pr.lat,pr.lng,o.lat,o.lng)::numeric,1),'ai',o.ai,
      'offers_n',(select count(*) from tam_offers f where f.order_id=o.id),
      'my_offer',(select jsonb_build_object('id',f.id,'price',f.price,'status',f.status,'counter_price',f.counter_price) from tam_offers f where f.order_id=o.id and f.pro_id=uid)) x
    from tam_orders o
    where o.status='open' and o.trade_id = any(pr.trades) and o.customer_id<>uid and o.created_at > now()-interval '24 hours'
      and (pr.lat is null or o.lat is null or tam_km(pr.lat,pr.lng,o.lat,o.lng) <= rad)
    order by o.created_at desc limit 60) q);
end $$;

create or replace function tam_offer(p_token text, p_order uuid, p jsonb) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); pr tam_pros; o tam_orders; f tam_offers; tr tam_trades; v_price numeric := (p->>'price')::numeric;
  maxr int := (tam_set('max_rounds')::text)::int;
begin
  select * into pr from tam_pros where user_id=uid;
  if pr.status<>'approved' then raise exception 'NOT_APPROVED'; end if;
  if pr.balance < -(tam_set('neg_limit')::text)::numeric then raise exception 'BALANCE'; end if;
  select * into o from tam_orders where id=p_order for update;
  if o.status<>'open' then raise exception 'CLOSED'; end if;
  if not (o.trade_id = any(pr.trades)) or o.customer_id=uid then raise exception 'FORBIDDEN'; end if;
  select * into tr from tam_trades where id=o.trade_id;
  if v_price is null or v_price < tr.min_price then raise exception 'MIN_PRICE:%', tr.min_price; end if;
  select * into f from tam_offers where order_id=o.id and pro_id=uid;
  if f.id is null then
    insert into tam_offers(order_id,pro_id,price,eta_min,parts_included,warranty_days,note)
    values (o.id,uid,v_price,coalesce((p->>'eta_min')::int,30),coalesce((p->>'parts_included')::boolean,false),
      coalesce((p->>'warranty_days')::int,tr.warranty_days),left(p->>'note',500)) returning * into f;
  else
    if f.status in ('lost','accepted') then raise exception 'CLOSED'; end if;
    if f.status='countered' and f.rounds >= maxr then raise exception 'ROUNDS'; end if;
    update tam_offers set price=v_price, eta_min=coalesce((p->>'eta_min')::int,eta_min), parts_included=coalesce((p->>'parts_included')::boolean,parts_included),
      warranty_days=coalesce((p->>'warranty_days')::int,warranty_days), note=coalesce(left(p->>'note',500),note),
      status = case when v_price = f.counter_price then 'agreed' else 'pending' end,
      rounds = rounds + case when f.status='countered' then 1 else 0 end, updated_at=now()
    where id=f.id returning * into f;
  end if;
  return to_jsonb(f);
end $$;

create or replace function tam_offer_withdraw(p_token text, p_offer uuid) returns void language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin update tam_offers set status='withdrawn', updated_at=now() where id=p_offer and pro_id=uid and status in ('pending','countered','agreed'); end $$;

create or replace function tam_counter(p_token text, p_offer uuid, p_price numeric) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); f tam_offers; o tam_orders; tr tam_trades; maxr int := (tam_set('max_rounds')::text)::int;
begin
  select * into f from tam_offers where id=p_offer for update;
  select * into o from tam_orders where id=f.order_id;
  if o.customer_id<>uid then raise exception 'FORBIDDEN'; end if;
  if o.status<>'open' then raise exception 'CLOSED'; end if;
  if f.status not in ('pending') then raise exception 'STATE'; end if;
  if f.rounds >= maxr then raise exception 'ROUNDS'; end if;
  select * into tr from tam_trades where id=o.trade_id;
  if p_price < tr.min_price then raise exception 'MIN_PRICE:%', tr.min_price; end if;
  if p_price >= f.price then raise exception 'COUNTER_HIGH'; end if;
  update tam_offers set counter_price=p_price, status='countered', updated_at=now() where id=f.id returning * into f;
  return to_jsonb(f);
end $$;

create or replace function tam_counter_reply(p_token text, p_offer uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); f tam_offers;
begin
  select * into f from tam_offers where id=p_offer and pro_id=uid for update;
  if f.id is null or f.status<>'countered' then raise exception 'STATE'; end if;
  if p_accept then update tam_offers set price=counter_price, status='agreed', rounds=rounds+1, updated_at=now() where id=f.id returning * into f;
  else update tam_offers set status='pending', rounds=rounds+1, updated_at=now() where id=f.id returning * into f; end if;
  return to_jsonb(f);
end $$;

create or replace function tam_choose(p_token text, p_offer uuid) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); f tam_offers; o tam_orders;
begin
  select * into f from tam_offers where id=p_offer;
  select * into o from tam_orders where id=f.order_id for update;
  if o.customer_id<>uid then raise exception 'FORBIDDEN'; end if;
  if o.status<>'open' then raise exception 'CLOSED'; end if;
  if f.status not in ('pending','agreed') then raise exception 'STATE'; end if;
  update tam_orders set status='accepted', pro_id=f.pro_id, offer_id=f.id, final_price=f.price, accepted_at=now(),
    start_code=lpad((floor(random()*10000))::int::text,4,'0') where id=o.id;
  update tam_offers set status='accepted', updated_at=now() where id=f.id;
  update tam_offers set status='lost', updated_at=now() where order_id=o.id and id<>f.id and status in ('pending','countered','agreed');
  return tam_order_get(p_token,o.id);
end $$;
