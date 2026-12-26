// Point of sale (schema v110): the owner sells in the shop; the cart and its totals are worked out here, and the
// database checks the stock, takes the pieces from the chosen branch and saves the sale as a paid order.
// The checkout's stock key (lib/paymob itemKey), copied here because that module uses Node's crypto and cannot
// load in the browser; tests/pos.test.ts checks that the two always agree.
const normName = (t: string) => String(t || '').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\u0640/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
export const posKey = (i: { name: string; variant?: string }) => normName(i.variant ? `${i.name} / ${i.variant}` : i.name).slice(0, 160);

export type PosLine = { key: string; name: string; variant?: string; price: number; qty: number };

const money = (v: unknown) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= 0 && n <= 500000 ? n : 0; };
const qtyOf = (v: unknown) => Math.max(1, Math.min(999, Math.floor(Number(v)) || 1));

/** Add one piece of a product (and option) to the cart; the same product and option adds to its line. */
export function addLine(lines: PosLine[], item: { name: string; variant?: string; price: number }): PosLine[] {
  const key = posKey(item);
  const at = lines.findIndex((l) => l.key === key);
  if (at >= 0) return lines.map((l, i) => (i === at ? { ...l, qty: qtyOf(l.qty + 1) } : l));
  return [...lines, { key, name: item.name, ...(item.variant ? { variant: item.variant } : {}), price: money(item.price), qty: 1 }].slice(0, 50);
}

/** Change a line's quantity or price as typed; a quantity of 0 or less removes the line. */
export function setLine(lines: PosLine[], key: string, change: { qty?: number; price?: number }): PosLine[] {
  if (change.qty != null && Number(change.qty) <= 0) return lines.filter((l) => l.key !== key);
  return lines.map((l) => (l.key === key ? { ...l, ...(change.qty != null ? { qty: qtyOf(change.qty) } : {}), ...(change.price != null ? { price: money(change.price) } : {}) } : l));
}

/** The cart's subtotal, the discount (never more than the subtotal) and what the customer pays. */
export function posTotals(lines: PosLine[], discount: unknown): { sub: number; disc: number; total: number } {
  const sub = Math.round(lines.reduce((a, l) => a + money(l.price) * qtyOf(l.qty), 0) * 100) / 100;
  const disc = Math.min(money(discount), sub);
  return { sub, disc, total: Math.round((sub - disc) * 100) / 100 };
}
