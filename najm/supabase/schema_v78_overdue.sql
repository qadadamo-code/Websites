-- NAJM v78 (13 Dec 2026): unpaid orders. The owner (or a member with the orders permission) can mark an order paid or
-- unpaid, and can turn on a daily notice for orders still unpaid after N days (memory.overdue_days, 1 to 90).
-- Card payments are already marked paid by the payment step; cash and transfer orders are marked by hand.

create or replace function public.najm_event_mark_paid(p_event bigint, p_paid boolean, p_method text default null) returns void
language plpgsql security definer set search_path = public as $$
declare ev najm_events;
begin
  select * into ev from najm_events where id = p_event;
  if ev.id is null or ev.type <> 'order' or not (ev.owner = auth.uid() or najm_member_has(ev.project_id, 'orders')) then raise exception 'NOT_FOUND'; end if;
  if coalesce(ev.data->>'verified', '') = 'true' and not p_paid then raise exception 'CARD_PAID'; end if;
  update najm_events set data = coalesce(data, '{}'::jsonb)
      || jsonb_build_object('paid', p_paid, 'paid_marked_at', case when p_paid then to_jsonb(now()) else 'null'::jsonb end)
      || case when p_paid and nullif(trim(p_method), '') is not null then jsonb_build_object('method', left(trim(p_method), 40)) else '{}'::jsonb end
    where id = p_event;
end $$;
revoke all on function public.najm_event_mark_paid(bigint, boolean, text) from public, anon;
grant execute on function public.najm_event_mark_paid(bigint, boolean, text) to authenticated;

-- daily: one notice per project and day when unpaid orders are older than the owner's chosen days
create or replace function public.najm_cron_overdue(p_secret text) returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if p_secret is null or p_secret <> (select value from najm_settings where key = 'cron_secret') then raise exception 'unauthorized'; end if;
  for r in
    select p.id, p.owner, p.name, count(e.id) c, coalesce(sum(e.total), 0) s
    from najm_projects p join najm_events e on e.project_id = p.id
    where p.archived_at is null and (p.memory->>'overdue_days') ~ '^[0-9]{1,2}$'
      and (p.memory->>'overdue_days')::int between 1 and 90
      and e.type = 'order' and coalesce(e.status, 'new') <> 'done' and coalesce(e.data->>'paid', 'false') <> 'true'
      and coalesce(e.data->>'test', 'false') <> 'true' and coalesce(e.total, 0) > 0
      and e.created_at < now() - make_interval(days => (p.memory->>'overdue_days')::int)
    group by p.id, p.owner, p.name
  loop
    if not exists(select 1 from najm_notifications x where x.user_id = r.owner and x.kind = 'overdue' and x.link = '/p/' || r.id || '?unpaid=1' and x.created_at > now() - interval '20 hours') then
      perform najm_notify(r.owner, 'overdue', 'طلبات لم تُدفع بعد',
        r.c || ' طلب في «' || r.name || '» لم يُدفع بعد مرور المدة التي حددتها، بإجمالي ' || to_char(r.s, 'FM999,999,990.##') || '.',
        '/p/' || r.id || '?unpaid=1');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.najm_cron_overdue(text) from public, authenticated;
grant execute on function public.najm_cron_overdue(text) to anon;
