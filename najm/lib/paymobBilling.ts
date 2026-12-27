import { createHmac, timingSafeEqual } from 'node:crypto';

// Server side of Najm's own Paymob billing (plans, add-on and star packs in EGP).
// Secrets (Vercel, server only): PAYMOB_SECRET_KEY, PAYMOB_API_KEY, PAYMOB_HMAC_SECRET.
// Public: NEXT_PUBLIC_PAYMOB_PUBLIC_KEY. Integration ids: PAYMOB_CARD_INTEGRATION (3-D Secure card),
// PAYMOB_WALLET_INTEGRATION (mobile wallets, optional), PAYMOB_MOTO_INTEGRATION (recurring charges, for plan setup).
export const PAYMOB_BASE = 'https://accept.paymob.com';

export function billingKeys() {
  return {
    secret: process.env.PAYMOB_SECRET_KEY || '',
    apiKey: process.env.PAYMOB_API_KEY || '',
    hmac: process.env.PAYMOB_HMAC_SECRET || '',
    pub: process.env.NEXT_PUBLIC_PAYMOB_PUBLIC_KEY || '',
    card: Number(process.env.PAYMOB_CARD_INTEGRATION || 0),
    wallet: Number(process.env.PAYMOB_WALLET_INTEGRATION || 0),
    moto: Number(process.env.PAYMOB_MOTO_INTEGRATION || 0),
  };
}
export const billingReady = () => { const k = billingKeys(); return !!(k.secret && k.hmac && k.pub && k.card > 0); };

const same = (a: string, b: string) => {
  const x = Buffer.from(String(a).toLowerCase()), y = Buffer.from(String(b).toLowerCase());
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

/** Subscription webhooks are signed over "<trigger_type>for<subscription_data.id>" with the merchant HMAC secret. */
export function verifySubscription(body: { trigger_type?: unknown; subscription_data?: { id?: unknown }; hmac?: unknown }, secret: string) {
  if (!secret || typeof body?.hmac !== 'string') return false;
  const msg = `${String(body.trigger_type ?? '')}for${String(body.subscription_data?.id ?? '')}`;
  return same(createHmac('sha512', secret).update(msg).digest('hex'), body.hmac);
}

/** A short-lived Paymob token (one hour) for the subscription APIs. */
export async function authToken(apiKey: string): Promise<string | null> {
  if (!apiKey) return null;
  try {
    const r = await fetch(`${PAYMOB_BASE}/api/auth/tokens`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ api_key: apiKey }), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    return r.ok && typeof j.token === 'string' ? j.token : null;
  } catch { return null; }
}

type Sub = { id: number | string; state?: string; next_billing?: string; amount_cents?: number; initial_transaction?: number | string };

/** The subscription a first payment created, looked up by that payment's transaction id. */
export async function subscriptionByTransaction(token: string, txn: string): Promise<Sub | null> {
  try {
    const r = await fetch(`${PAYMOB_BASE}/api/acceptance/subscriptions?transaction=${encodeURIComponent(txn)}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) return null;
    const list: Sub[] = Array.isArray(j) ? j : Array.isArray(j.results) ? j.results : j.id ? [j] : [];
    return list.find((s) => String(s.initial_transaction ?? '') === String(txn)) || list[0] || null;
  } catch { return null; }
}

export async function cancelSubscription(token: string, id: string): Promise<boolean> {
  try {
    const r = await fetch(`${PAYMOB_BASE}/api/acceptance/subscriptions/${encodeURIComponent(id)}/cancel`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000) });
    return r.ok;
  } catch { return false; }
}

export async function createPlan(token: string, o: { name: string; amountCents: number; integration: number; webhookUrl: string }) {
  const r = await fetch(`${PAYMOB_BASE}/api/acceptance/subscription-plans`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ frequency: 30, name: o.name.slice(0, 200), amount_cents: o.amountCents, use_transaction_amount: false, is_active: true, integration: o.integration, webhook_url: o.webhookUrl, reminder_days: '3', retrial_days: '3' }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok && j.id ? { ok: true as const, id: Number(j.id) } : { ok: false as const, error: String(j?.detail || j?.message || r.status) };
}

/** Creates the payment intention for a Najm checkout; a subscription plan id makes it a monthly subscription. */
export async function createBillingIntention(o: {
  secretKey: string; integrations: number[]; ref: string; lines: { name: string; amount: number }[];
  customer: { name: string; email: string; phone: string }; notificationUrl: string; redirectionUrl: string; subPlanId?: number | null;
}): Promise<{ ok: true; clientSecret: string; orderId: string } | { ok: false; error: string }> {
  const [first, ...rest] = (o.customer.name || 'Najm customer').trim().split(/\s+/);
  const total = o.lines.reduce((a, l) => a + Math.round(l.amount * 100), 0);
  const body: Record<string, unknown> = {
    amount: total, currency: 'EGP', payment_methods: o.integrations,
    items: o.lines.map((l) => ({ name: l.name.slice(0, 50), amount: Math.round(l.amount * 100), quantity: 1 })),
    billing_data: { first_name: first || 'Najm', last_name: rest.join(' ') || 'Customer', email: o.customer.email || 'customer@example.com', phone_number: o.customer.phone || '+201000000000',
      street: 'NA', building: 'NA', apartment: 'NA', floor: 'NA', city: 'NA', state: 'NA', country: 'EG' },
    special_reference: o.ref, notification_url: o.notificationUrl, redirection_url: o.redirectionUrl,
  };
  if (o.subPlanId) body.subscription_plan_id = o.subPlanId;
  try {
    const r = await fetch(`${PAYMOB_BASE}/v1/intention/`, { method: 'POST', headers: { authorization: `Token ${o.secretKey}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    const oid = j.intention_order_id ?? j.order_id ?? (j.order && typeof j.order === 'object' ? j.order.id : null);
    if (!r.ok || !j.client_secret || !oid) return { ok: false, error: r.status === 401 || r.status === 403 ? 'KEYS' : r.status === 404 ? 'INTEGRATION' : 'PAYMOB' };
    return { ok: true, clientSecret: String(j.client_secret), orderId: String(oid) };
  } catch { return { ok: false, error: 'PAYMOB' }; }
}
