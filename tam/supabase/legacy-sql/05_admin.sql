create or replace function tam_claim_admin(p_token text, p_code text) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); c text := tam_set('admin_claim')#>>'{}';
begin
  if c is null or length(c)<8 or p_code is distinct from c then raise exception 'CODE'; end if;
  update tam_users set role='admin' where id=uid;
  insert into tam_pros(user_id) values (uid) on conflict do nothing;
  update tam_settings set value='null' where key='admin_claim';
  return tam_me(p_token);
end $$;

create or replace function tam_admin(p_token text, p_action text, p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public, extensions as $$
declare uid uuid := tam_uid(p_token); r jsonb; t tam_wallet_tx;
begin
  if not tam_is_admin(uid) then raise exception 'FORBIDDEN'; end if;
  case p_action
  when 'stats' then
    r := jsonb_build_object(
      'users',(select count(*) from tam_users where role='customer'),
      'pros',(select jsonb_object_agg(status,n) from (select status,count(*) n from tam_pros group by status) q),
      'online',(select count(*) from tam_pros where online and loc_at>now()-interval '30 minutes'),
      'orders',(select jsonb_object_agg(status,n) from (select status,count(*) n from tam_orders group by status) q),
      'gmv',(select coalesce(sum(final_price),0) from tam_orders where status='completed'),
      'commission',(select coalesce(sum(commission),0) from tam_orders where status='completed'),
      'gmv_7d',(select coalesce(sum(final_price),0) from tam_orders where status='completed' and completed_at>now()-interval '7 days'),
      'disputes_open',(select count(*) from tam_disputes where status='open'),
      'topups_pending',(select count(*) from tam_wallet_tx where kind='topup' and status='pending'),
      'by_trade',(select coalesce(jsonb_agg(jsonb_build_object('trade',trade_id,'n',n,'avg',avgp) order by n desc),'[]') from
         (select trade_id,count(*) n,round(avg(final_price)) avgp from tam_orders group by trade_id) q),
      'daily',(select coalesce(jsonb_agg(jsonb_build_object('d',d,'n',n) order by d),'[]') from
         (select date_trunc('day',created_at)::date d,count(*) n from tam_orders where created_at>now()-interval '14 days' group by 1) q),
      'cancel_rate',(select round(100.0*count(*) filter (where status='cancelled')/greatest(count(*),1),1) from tam_orders));
  when 'pros' then
    r := (select coalesce(jsonb_agg(tam_pro_json(p2.user_id) || jsonb_build_object('status',p2.status,'phone',u.phone,'submitted_at',p2.submitted_at,
           'balance',p2.balance,'online',p2.online,'cancel_n',u.cancel_n,'blocked',u.blocked,'reject_reason',p2.reject_reason) order by p2.submitted_at desc nulls last),'[]')
          from tam_pros p2 join tam_users u on u.id=p2.user_id where (p->>'status' is null or p2.status=p->>'status'));
  when 'pro_docs' then
    r := (select coalesce(jsonb_object_agg(kind,data),'{}') from tam_docs where user_id=(p->>'id')::uuid);
  when 'pro_status' then
    update tam_pros set status=p->>'status', reject_reason=p->>'reason', approved_at=case when p->>'status'='approved' then now() else approved_at end,
      online = case when p->>'status'='approved' then online else false end where user_id=(p->>'id')::uuid;
    r := jsonb_build_object('ok',true);
  when 'orders' then
    r := (select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'code',o.code,'trade_id',o.trade_id,'title',o.title,'status',o.status,'offer_price',o.offer_price,
           'final_price',o.final_price,'commission',o.commission,'created_at',o.created_at,'customer',c.name,'customer_phone',c.phone,'pro',pu.name,
           'offers_n',(select count(*) from tam_offers f where f.order_id=o.id)) order by o.created_at desc),'[]')
          from (select * from tam_orders where (p->>'status' is null or status=p->>'status') order by created_at desc limit 300) o
          join tam_users c on c.id=o.customer_id left join tam_users pu on pu.id=o.pro_id);
  when 'disputes' then
    r := (select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('code',o.code,'by',u.name,'title',o.title) order by d.created_at desc),'[]')
          from tam_disputes d join tam_orders o on o.id=d.order_id join tam_users u on u.id=d.opened_by);
  when 'dispute_resolve' then
    update tam_disputes set status='resolved', resolution=p->>'resolution', resolved_at=now() where id=(p->>'id')::uuid;
    if (p->>'refund_commission')::boolean then
      update tam_pros set balance=balance+o.commission from tam_orders o, tam_disputes d where d.id=(p->>'id')::uuid and o.id=d.order_id and tam_pros.user_id=o.pro_id;
    end if;
    r := jsonb_build_object('ok',true);
  when 'topups' then
    r := (select coalesce(jsonb_agg(to_jsonb(t2) || jsonb_build_object('name',u.name,'phone',u.phone) order by t2.created_at desc),'[]')
          from (select * from tam_wallet_tx where kind='topup' order by created_at desc limit 100) t2 join tam_users u on u.id=t2.user_id);
  when 'topup_set' then
    select * into t from tam_wallet_tx where id=(p->>'id')::uuid and status='pending';
    if t.id is null then raise exception 'STATE'; end if;
    if (p->>'ok')::boolean then
      update tam_wallet_tx set status='done' where id=t.id;
      update tam_pros set balance=balance+t.amount where user_id=t.user_id;
    else update tam_wallet_tx set status='rejected' where id=t.id; end if;
    r := jsonb_build_object('ok',true);
  when 'adjust' then
    update tam_pros set balance=balance+(p->>'amount')::numeric where user_id=(p->>'id')::uuid;
    insert into tam_wallet_tx(user_id,amount,kind,note) values ((p->>'id')::uuid,(p->>'amount')::numeric,'adjust',coalesce(p->>'note','تسوية إدارية'));
    r := jsonb_build_object('ok',true);
  when 'users' then
    r := (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'phone',phone,'role',role,'blocked',blocked,'cancel_n',cancel_n,'created_at',created_at,
           'rating',case when rating_n>0 then round(rating_sum::numeric/rating_n,1) end,
           'orders',(select count(*) from tam_orders o where o.customer_id=u.id)) order by created_at desc),'[]') from tam_users u);
  when 'block' then
    update tam_users set blocked=(p->>'blocked')::boolean where id=(p->>'id')::uuid and role<>'admin';
    if (p->>'blocked')::boolean then delete from tam_sessions where user_id=(p->>'id')::uuid; update tam_pros set online=false where user_id=(p->>'id')::uuid; end if;
    r := jsonb_build_object('ok',true);
  when 'settings' then
    r := (select jsonb_object_agg(key,value) from tam_settings where key<>'admin_claim');
  when 'setting_set' then
    if p->>'key' = 'admin_claim' then raise exception 'FORBIDDEN'; end if;
    insert into tam_settings(key,value) values (p->>'key',p->'value') on conflict (key) do update set value=excluded.value;
    r := jsonb_build_object('ok',true);
  when 'trades' then
    r := (select jsonb_agg(to_jsonb(t3) order by sort) from tam_trades t3);
  when 'trade_set' then
    insert into tam_trades(id,name_ar,name_en,icon,grp,min_price,commission,warranty_days,sort,active)
    values (p->>'id',p->>'name_ar',p->>'name_en',coalesce(p->>'icon','wrench'),coalesce(p->>'grp','home'),coalesce((p->>'min_price')::int,100),
      coalesce((p->>'commission')::numeric,0.10),coalesce((p->>'warranty_days')::int,30),coalesce((p->>'sort')::int,99),coalesce((p->>'active')::boolean,true))
    on conflict (id) do update set name_ar=excluded.name_ar,name_en=excluded.name_en,icon=excluded.icon,grp=excluded.grp,min_price=excluded.min_price,
      commission=excluded.commission,warranty_days=excluded.warranty_days,sort=excluded.sort,active=excluded.active;
    r := jsonb_build_object('ok',true);
  when 'live' then
    r := jsonb_build_object(
      'pros',(select coalesce(jsonb_agg(jsonb_build_object('id',p4.user_id,'name',u.name,'lat',p4.lat,'lng',p4.lng,'trades',p4.trades)),'[]')
              from tam_pros p4 join tam_users u on u.id=p4.user_id where p4.online and p4.lat is not null and p4.loc_at>now()-interval '30 minutes'),
      'orders',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code,'lat',lat,'lng',lng,'status',status,'trade_id',trade_id)),'[]')
              from tam_orders where status in ('open','accepted','on_way','arrived','working')));
  else raise exception 'ACTION';
  end case;
  return r;
end $$;

-- lock down: only the RPCs above are the way in
revoke all on tam_users, tam_sessions, tam_pros, tam_docs, tam_orders, tam_offers, tam_extras, tam_messages, tam_reviews, tam_wallet_tx, tam_disputes, tam_settings from anon, authenticated;
revoke execute on function tam_uid(text), tam_new_session(uuid), tam_is_admin(uuid), tam_set(text), tam_commission_rate(uuid,text) from public, anon, authenticated;
