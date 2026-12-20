-- v90: what a product costs the owner, so the sales report can show profit. Additive only.
-- The public catalogue function lists its columns one by one, so the cost never reaches a visitor.
alter table public.najm_products add column if not exists cost numeric(12,2);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'najm_products_cost_ok') then
    alter table public.najm_products add constraint najm_products_cost_ok check (cost is null or (cost >= 0 and cost <= 500000));
  end if;
end $$;
