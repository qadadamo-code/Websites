import { normName } from '@/lib/paymob';

// Profit on what was sold, from the cost the owner typed for each product (schema v90).
// Only lines whose product has a cost are counted, and the report says how much of the sales that covers.

export type ProfitOrder = { items?: { name?: string; qty?: number; price?: number }[] | null; discount?: number | null };
export type ProfitRow = { name: string; qty: number; sales: number; cost: number; profit: number };
export type Profit = { sales: number; known_sales: number; cost: number; profit: number; margin: number | null; discounts: number; missing: string[]; rows: ProfitRow[] };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function profitOf(orders: ProfitOrder[], products: { key: string; name?: string; cost?: number | null }[]): Profit {
  const costs = new Map<string, number>();
  for (const p of products) { const c = Number(p.cost); if (p.cost != null && Number.isFinite(c) && c >= 0) costs.set(normName(p.key).slice(0, 160), c); }
  const rows = new Map<string, ProfitRow>(); const missing = new Map<string, number>();
  let sales = 0, known = 0, cost = 0, discounts = 0;
  for (const o of orders) {
    discounts += Math.max(0, Number(o.discount) || 0);
    for (const i of Array.isArray(o.items) ? o.items : []) {
      const qty = Math.max(0, Math.floor(Number(i?.qty) || 0)); const price = Number(i?.price) || 0; const name = String(i?.name || '').trim();
      if (!qty || price <= 0 || !name) continue;
      const line = price * qty; sales += line;
      const key = normName(name).slice(0, 160); const c = costs.get(key);
      if (c == null) { missing.set(name, (missing.get(name) || 0) + line); continue; }
      known += line; cost += c * qty;
      const row = rows.get(key) || { name, qty: 0, sales: 0, cost: 0, profit: 0 };
      row.qty += qty; row.sales += line; row.cost += c * qty; row.profit = row.sales - row.cost; rows.set(key, row);
    }
  }
  const profit = known - cost;
  return {
    sales: r2(sales), known_sales: r2(known), cost: r2(cost), profit: r2(profit), margin: known > 0 ? Math.round((profit / known) * 1000) / 10 : null, discounts: r2(discounts),
    missing: Array.from(missing).sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]),
    rows: Array.from(rows.values()).map((x) => ({ ...x, sales: r2(x.sales), cost: r2(x.cost), profit: r2(x.profit) })).sort((a, b) => b.profit - a.profit).slice(0, 20),
  };
}
