create or replace function tam_order_action(p_token text, p_id uuid, p_action text, p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); o tam_orders; f tam_offers; total numeric; rate numeric; fee numeric := (tam_set('visit_fee')::text)::numeric;
begin
  select * into o from tam_orders where id=p_id for update;
  if o.id is null then raise exception 'NOT_FOUND'; end if;
  if p_action in ('on_way','arrived','start','done','pro_cancel') and o.pro_id is distinct from uid then raise exception 'FORBIDDEN'; end if;
  if p_action in ('confirm','cancel','pay_method') and o.customer_id<>uid then raise exception 'FORBIDDEN'; end if;
  case p_action
  when 'on_way' then
    if o.status<>'accepted' then raise exception 'STATE'; end if;
    update tam_orders set status='on_way' where id=o.id;
  when 'arrived' then
    if o.status not in ('accepted','on_way') then raise exception 'STATE'; end if;
    update tam_orders set status='arrived', arrived_at=now() where id=o.id;
  when 'start' then
    if o.status not in ('accepted','on_way','arrived') then raise exception 'STATE'; end if;
    if coalesce(p->>'code','') <> o.start_code then raise exception 'CODE'; end if;
    update tam_orders set status='working', started_at=now(), arrived_at=coalesce(arrived_at,now()) where id=o.id;
  when 'done' then
    if o.status<>'working' then raise exception 'STATE'; end if;
    if exists(select 1 from tam_extras where order_id=o.id and status='pending') then raise exception 'EXTRA_PENDING'; end if;
    update tam_orders set status='done', done_at=now(), done_photo=p->>'photo' where id=o.id;
  when 'confirm' then
    if o.status<>'done' then raise exception 'STATE'; end if;
    select * into f from tam_offers where id=o.offer_id;
    total := o.final_price + coalesce((select sum(amount) from tam_extras where order_id=o.id and status='approved'),0);
    rate := tam_commission_rate(o.pro_id,o.trade_id);
    update tam_orders set status='completed', completed_at=now(), final_price=total, commission=round(total*rate,2),
      warranty_until = case when coalesce(f.warranty_days,0)>0 then now() + make_interval(days => f.warranty_days) end where id=o.id;
    update tam_pros set balance=balance - round(total*rate,2), jobs_done=jobs_done+1 where user_id=o.pro_id;
    insert into tam_wallet_tx(user_id,amount,kind,order_id,note) values (o.pro_id,-round(total*rate,2),'commission',o.id,'عمولة طلب #'||o.code);
  when 'cancel' then
    if o.status in ('completed','cancelled','expired','done') then raise exception 'STATE'; end if;
    update tam_orders set status='cancelled', cancel_by=uid, cancel_reason=left(p->>'reason',300),
      visit_fee = case when o.status in ('arrived','working') then fee else 0 end where id=o.id;
    update tam_offers set status='lost' where order_id=o.id and status in ('pending','countered','agreed');
    if o.status not in ('open') then update tam_users set cancel_n=cancel_n+1 where id=uid; end if;
  when 'pro_cancel' then
    if o.status not in ('accepted','on_way','arrived') then raise exception 'STATE'; end if;
    update tam_offers set status='withdrawn' where id=o.offer_id;
    update tam_offers set status='pending' where order_id=o.id and status='lost';
    update tam_orders set status='open', pro_id=null, offer_id=null, final_price=null, start_code=null, accepted_at=null, arrived_at=null where id=o.id;
    update tam_users set cancel_n=cancel_n+1 where id=uid;
    insert into tam_messages(order_id,sender_id,body) values (o.id,uid,'[system] pro_cancel: '||coalesce(left(p->>'reason',200),''));
  else raise exception 'ACTION';
  end case;
  return tam_order_get(p_token,o.id);
end $$;

create or replace function tam_extra(p_token text, p_order uuid, p_amount numeric, p_note text, p_photo text) returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); o tam_orders;
begin
  select * into o from tam_orders where id=p_order;
  if o.pro_id is distinct from uid then raise exception 'FORBIDDEN'; end if;
  if o.status not in ('arrived','working') then raise exception 'STATE'; end if;
  if p_amount is null or p_amount<=0 then raise exception 'AMOUNT'; end if;
  insert into tam_extras(order_id,amount,note,photo) values (o.id,p_amount,left(p_note,400),p_photo);
  return tam_order_get(p_token,o.id);
end $$;

create or replace function tam_extra_answer(p_token text, p_extra uuid, p_ok boolean) returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); e tam_extras; o tam_orders;
begin
  select * into e from tam_extras where id=p_extra; select * into o from tam_orders where id=e.order_id;
  if o.customer_id<>uid then raise exception 'FORBIDDEN'; end if;
  if e.status<>'pending' then raise exception 'STATE'; end if;
  update tam_extras set status=case when p_ok then 'approved' else 'rejected' end where id=e.id;
  return tam_order_get(p_token,o.id);
end $$;

create or replace function tam_message(p_token text, p_order uuid, p_body text, p_media text default null) returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); o tam_orders; b text;
begin
  select * into o from tam_orders where id=p_order;
  if uid not in (o.customer_id, coalesce(o.pro_id,'00000000-0000-0000-0000-000000000000')) then raise exception 'FORBIDDEN'; end if;
  b := left(coalesce(p_body,''),1000);
  b := regexp_replace(translate(b,'٠١٢٣٤٥٦٧٨٩','0123456789'),'(\+?\d[\d\s\-]{7,}\d)','•••','g');
  if length(trim(b))=0 and p_media is null then raise exception 'EMPTY'; end if;
  insert into tam_messages(order_id,sender_id,body,media) values (o.id,uid,b,p_media);
  return jsonb_build_object('ok',true,'masked',b<>coalesce(p_body,''));
end $$;

create or replace function tam_review(p_token text, p_order uuid, p_stars int, p_body text) returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); o tam_orders; target uuid;
begin
  select * into o from tam_orders where id=p_order;
  if o.status<>'completed' then raise exception 'STATE'; end if;
  target := case when uid=o.customer_id then o.pro_id when uid=o.pro_id then o.customer_id end;
  if target is null then raise exception 'FORBIDDEN'; end if;
  insert into tam_reviews(order_id,from_id,to_id,stars,body) values (o.id,uid,target,least(5,greatest(1,p_stars)),left(p_body,800));
  update tam_users set rating_sum=rating_sum+least(5,greatest(1,p_stars)), rating_n=rating_n+1 where id=target;
  return tam_order_get(p_token,o.id);
end $$;

create or replace function tam_pro_reviews(p_pro uuid) returns jsonb language sql stable security definer set search_path=public, extensions as $$
  select jsonb_build_object('pro',tam_pro_json(p_pro),'reviews',(select coalesce(jsonb_agg(jsonb_build_object('stars',r.stars,'body',r.body,'at',r.created_at,
     'by',split_part(u.name,' ',1),'trade',o.trade_id) order by r.created_at desc),'[]')
   from (select * from tam_reviews where to_id=p_pro order by created_at desc limit 30) r join tam_users u on u.id=r.from_id join tam_orders o on o.id=r.order_id)) $$;

create or replace function tam_wallet(p_token text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin
  return jsonb_build_object('balance',(select balance from tam_pros where user_id=uid),'neg_limit',tam_set('neg_limit'),
    'instapay',tam_set('pay_instapay'),'vfcash',tam_set('pay_vfcash'),
    'earned_month',(select coalesce(sum(final_price),0) from tam_orders where pro_id=uid and status='completed' and completed_at>date_trunc('month',now())),
    'jobs_month',(select count(*) from tam_orders where pro_id=uid and status='completed' and completed_at>date_trunc('month',now())),
    'earned_week',(select coalesce(sum(final_price),0) from tam_orders where pro_id=uid and status='completed' and completed_at>now()-interval '7 days'),
    'tx',(select coalesce(jsonb_agg(to_jsonb(t) - 'receipt' order by t.created_at desc),'[]') from (select * from tam_wallet_tx where user_id=uid order by created_at desc limit 50) t));
end $$;

create or replace function tam_topup(p_token text, p_amount numeric, p_receipt text) returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token);
begin
  if p_amount is null or p_amount < 20 then raise exception 'AMOUNT'; end if;
  insert into tam_wallet_tx(user_id,amount,kind,note,receipt,status) values (uid,p_amount,'topup','شحن رصيد',p_receipt,'pending');
  return tam_wallet(p_token);
end $$;

create or replace function tam_dispute(p_token text, p_order uuid, p_reason text, p_media jsonb default '[]') returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); o tam_orders;
begin
  select * into o from tam_orders where id=p_order;
  if uid not in (o.customer_id, coalesce(o.pro_id,'00000000-0000-0000-0000-000000000000')) then raise exception 'FORBIDDEN'; end if;
  if exists(select 1 from tam_disputes where order_id=o.id and status='open') then raise exception 'OPEN'; end if;
  insert into tam_disputes(order_id,opened_by,reason,media) values (o.id,uid,left(p_reason,1500),
    coalesce((select array_agg(x) from jsonb_array_elements_text(p_media) x),'{}'));
  return tam_order_get(p_token,o.id);
end $$;

create or replace function tam_public() returns jsonb language sql stable security definer set search_path=public, extensions as $$
  select jsonb_build_object(
    'trades',(select jsonb_agg(jsonb_build_object('id',id,'ar',name_ar,'en',name_en,'icon',icon,'grp',grp,'min_price',min_price,'warranty_days',warranty_days) order by sort) from tam_trades where active),
    'stats',jsonb_build_object('pros',(select count(*) from tam_pros where status='approved'),'jobs',(select count(*) from tam_orders where status='completed'),
      'online',(select count(*) from tam_pros where online and loc_at>now()-interval '30 minutes')),
    'support_wa',tam_set('support_wa'),'visit_fee',tam_set('visit_fee'),'max_rounds',tam_set('max_rounds')) $$;

-- price benchmark: median completed price for a trade (neighbourhood pricing)
create or replace function tam_price_hint(p_trade text, p_lat double precision, p_lng double precision) returns jsonb
language sql stable security definer set search_path=public, extensions as $$
  select jsonb_build_object('n',count(*),'p25',percentile_cont(0.25) within group (order by final_price),
    'p50',percentile_cont(0.5) within group (order by final_price),'p75',percentile_cont(0.75) within group (order by final_price))
  from tam_orders where trade_id=p_trade and status='completed' and (p_lat is null or tam_km(p_lat,p_lng,lat,lng)<15) $$;
