// Store expenses (schema v107): one row per cost the owner records. Kept small and checked here and in the table.

export const EXPENSE_KINDS: [string, string, string][] = [
  ['shipping', 'شحن وتوصيل', 'Shipping and delivery'], ['ads', 'إعلانات وتسويق', 'Ads and marketing'], ['packaging', 'تغليف', 'Packaging'],
  ['rent', 'إيجار', 'Rent'], ['wages', 'رواتب', 'Wages'], ['fees', 'رسوم الدفع والمنصات', 'Payment and platform fees'], ['other', 'أخرى', 'Other'],
];

export type ExpenseRow = { spent_on: string; category: string; amount: number; note: string | null };

/** Validate what was typed for one expense. */
export function cleanExpense(raw: unknown): { ok: true; row: ExpenseRow } | { ok: false; error: 'AMOUNT' | 'DATE' | 'KIND' } {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const amount = Math.round(Number(String(o.amount ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) return { ok: false, error: 'AMOUNT' };
  const d = String(o.spent_on ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d + 'T00:00:00Z'))) return { ok: false, error: 'DATE' };
  const category = String(o.category ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!category) return { ok: false, error: 'KIND' };
  const note = String(o.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { ok: true, row: { spent_on: d, category, amount, note: note || null } };
}

/** Total of the expenses dated on or after a day (YYYY-MM-DD). */
export const expensesSince = (rows: { spent_on: string; amount: number | string }[], since: string) =>
  Math.round(rows.filter((r) => r.spent_on >= since).reduce((a, r) => a + Number(r.amount || 0), 0) * 100) / 100;
