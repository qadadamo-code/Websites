// Najm's own plans paid in EGP through Paymob. Public values only: safe in the browser.
// NEXT_PUBLIC_PAYMOB_BILLING=1 shows the method on /billing once the server keys are set.
// NEXT_PUBLIC_PAYMOB_SUB_PLANS maps plans to Paymob subscription plan ids, for example
// "start:1201,pro:1202,business:1203,wa:1204". A plan with an id renews by itself every 30 days.
export const PAYMOB_BILLING_ON = process.env.NEXT_PUBLIC_PAYMOB_BILLING === '1';

export function parseSubPlans(raw: string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of (raw || '').split(',')) {
    const [k, v] = part.split(':').map((x) => x.trim());
    const n = Number(v);
    if (k && /^(start|pro|business|wa)$/.test(k) && Number.isInteger(n) && n > 0) out[k] = n;
  }
  return out;
}
export const PAYMOB_SUB_PLANS = parseSubPlans(process.env.NEXT_PUBLIC_PAYMOB_SUB_PLANS);

export type PaymobItem = { plan: string; months?: number; stars?: number };

/** The items a Paymob checkout accepts: one main plan, the WhatsApp add-on, both, or one star pack. */
export function validItems(items: unknown): PaymobItem[] | null {
  if (!Array.isArray(items) || items.length < 1 || items.length > 2) return null;
  const out: PaymobItem[] = [];
  for (const x of items) {
    if (!x || typeof x !== 'object') return null;
    const o = x as Record<string, unknown>;
    const plan = String(o.plan || '');
    if (!['start', 'pro', 'business', 'wa', 'pack'].includes(plan)) return null;
    const months = plan === 'wa' || plan === 'pack' ? 1 : Number(o.months ?? 1);
    if (months !== 1 && months !== 12) return null;
    const stars = plan === 'pack' ? Number(o.stars) : undefined;
    if (plan === 'pack' && !(Number.isInteger(stars) && stars! > 0)) return null;
    out.push(plan === 'pack' ? { plan, months, stars } : { plan, months });
  }
  if (out.length === 2) {
    const ps = out.map((x) => x.plan);
    if (!ps.includes('wa') || !ps.some((p) => ['start', 'pro', 'business'].includes(p))) return null;
  }
  return out;
}

/**
 * The Paymob subscription plan for a checkout, or null for a one-time payment. Only one monthly item with no
 * discount code renews by itself: a subscription charges one plan at its full price.
 */
export function subPlanFor(items: PaymobItem[], coupon: string | null | undefined, map: Record<string, number> = PAYMOB_SUB_PLANS): number | null {
  if (items.length !== 1 || (coupon || '').trim()) return null;
  const [i] = items;
  if (i.plan === 'pack' || (i.months ?? 1) !== 1) return null;
  return map[i.plan] || null;
}
