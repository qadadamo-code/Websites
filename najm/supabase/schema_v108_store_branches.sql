-- v108 (26 Dec 2026): stock per branch or warehouse. Additive: a store with no branches works exactly as before.
-- najm_store.branches: the owner's branch names (up to 10). najm_stock.branch_qty: {"branch": qty}.
-- When a product has branch quantities, its total (qty, which the checkout reads) is their sum. Any change to the
-- total from elsewhere (a paid order, a restocked return, the owner typing a new total) is applied to the branches:
-- a decrease comes from the branch with the most stock first, an increase goes to the branch with the most stock.
alter table public.najm_store add column if not exists branches jsonb not null default '[]'::jsonb;
alter table public.najm_stock add column if not exists branch_qty jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'najm_store_branches_ok') then
    alter table public.najm_store add constraint najm_store_branches_ok check (jsonb_typeof(branches) = 'array' and jsonb_array_length(branches) <= 10 and pg_column_size(branches) <= 1500);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'najm_stock_branch_qty_ok') then
    alter table public.najm_stock add constraint najm_stock_branch_qty_ok check (jsonb_typeof(branch_qty) = 'object' and pg_column_size(branch_qty) <= 2000);
  end if;
end $$;

create or replace function public.najm_stock_branch_sync() returns trigger
language plpgsql set search_path = public as $$
declare d int; r record; take int; total int;
begin
  if new.branch_qty is null or new.branch_qty = '{}'::jsonb then return new; end if;
  -- keep only whole, non-negative quantities
  select coalesce(jsonb_object_agg(key, greatest(coalesce(nullif(regexp_replace(value, '[^0-9-]', '', 'g'), '')::int, 0), 0)), '{}'::jsonb)
    into new.branch_qty from jsonb_each_text(new.branch_qty) where char_length(key) between 1 and 60;
  if tg_op = 'UPDATE' and new.branch_qty = old.branch_qty and new.qty is distinct from old.qty then
    d := coalesce(new.qty, 0) - coalesce(old.qty, 0);
    if d > 0 then
      select key into r from jsonb_each_text(new.branch_qty) order by value::int desc, key limit 1;
      new.branch_qty := jsonb_set(new.branch_qty, array[r.key], to_jsonb((new.branch_qty ->> r.key)::int + d));
    else
      d := -d;
      for r in select key, value::int as v from jsonb_each_text(new.branch_qty) order by value::int desc, key loop
        exit when d <= 0;
        take := least(r.v, d);
        new.branch_qty := jsonb_set(new.branch_qty, array[r.key], to_jsonb(r.v - take));
        d := d - take;
      end loop;
    end if;
  end if;
  select coalesce(sum(value::int), 0) into total from jsonb_each_text(new.branch_qty);
  new.qty := total;
  return new;
end $$;

drop trigger if exists najm_stock_branch_sync on public.najm_stock;
create trigger najm_stock_branch_sync before insert or update on public.najm_stock
  for each row execute function public.najm_stock_branch_sync();
