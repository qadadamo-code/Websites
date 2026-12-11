import { createHmac, timingSafeEqual } from 'node:crypto';

// Paymob (Egypt) for payments inside published sites. Each site owner uses their own Paymob account:
// the secret key creates a payment intention, the public key opens Paymob's hosted checkout,
// and the HMAC secret proves that a callback really came from Paymob.
export const PAYMOB_API = 'https://accept.paymob.com/v1/intention/';
export const PAYMOB_CHECKOUT = 'https://eg.checkout.paymob.com/';

export type PayItem = { name: string; price: number; qty: number };
export type PayCustomer = { name: string; phone: string; email?: string; address?: string; notes?: string };

export function checkoutUrl(publicKey: string, clientSecret: string) {
  return `${PAYMOB_CHECKOUT}?publicKey=${encodeURIComponent(publicKey)}&clientSecret=${encodeURIComponent(clientSecret)}`;
}

/** Create a payment intention. Amounts are sent in piasters (EGP x 100). */
export async function createIntention(o: {
  secretKey: string; integrationIds: number[]; ref: string; items: PayItem[]; total: number; customer: PayCustomer;
  notificationUrl: string; redirectionUrl: string;
}): Promise<{ ok: true; clientSecret: string; id: string; orderId: string | null } | { ok: false; error: string }> {
  const [first, ...rest] = (o.customer.name || 'Customer').trim().split(/\s+/);
  const NA = 'NA';
  const body = {
    amount: Math.round(o.total * 100),
    currency: 'EGP',
    payment_methods: o.integrationIds,
    items: o.items.map((i) => ({ name: i.name.slice(0, 50), amount: Math.round(i.price * 100), quantity: i.qty })),
    billing_data: {
      first_name: first || 'Customer', last_name: rest.join(' ') || NA, phone_number: o.customer.phone,
      email: o.customer.email || 'customer@example.com', street: (o.customer.address || NA).slice(0, 120),
      building: NA, apartment: NA, floor: NA, city: NA, state: NA, country: 'EG',
    },
    special_reference: o.ref,
    notification_url: o.notificationUrl,
    redirection_url: o.redirectionUrl,
  };
  try {
    const r = await fetch(PAYMOB_API, {
      method: 'POST', headers: { authorization: `Token ${o.secretKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.client_secret) return { ok: false, error: r.status === 401 || r.status === 403 ? 'KEYS' : r.status === 404 ? 'INTEGRATION' : 'PAYMOB' };
    // Paymob's own order id for this intention: every signed result for this order carries it, so a result can't be reused on another order.
    const oid = j.intention_order_id ?? j.order_id ?? (j.order && typeof j.order === 'object' ? j.order.id : null);
    return { ok: true, clientSecret: String(j.client_secret), id: String(j.id || ''), orderId: oid ? String(oid) : null };
  } catch { return { ok: false, error: 'PAYMOB' }; }
}

// Paymob signs a transaction with HMAC-SHA512 over these values, joined in this order with no separator.
// In the POST callback they sit under `obj` (id, order.id); in the redirect they are query parameters (id, order).
const KEYS = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure',
  'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending',
  'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success'] as const;

const str = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v));
function pick(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}
function same(a: string, b: string) {
  const x = Buffer.from(a.toLowerCase()), y = Buffer.from(b.toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Check the HMAC of a POST transaction callback (body.obj). */
export function verifyCallback(obj: Record<string, unknown>, hmac: string, secret: string) {
  const s = KEYS.map((k) => str(pick(obj, k))).join('');
  return same(createHmac('sha512', secret).update(s).digest('hex'), hmac);
}

/** Check the HMAC of the redirect back to the site (query parameters). */
export function verifyRedirect(q: URLSearchParams, hmac: string, secret: string) {
  // The redirect names the order "order_id" (current docs) or "order" (older accounts).
  const s = KEYS.map((k) => (k === 'order.id' ? q.get('order_id') ?? q.get('order') : q.get(k)) ?? '').join('');
  return same(createHmac('sha512', secret).update(s).digest('hex'), hmac);
}

/** Validate what a site sends: up to 40 lines, positive prices, a total under 1,000,000 EGP. */
export function cleanItems(raw: unknown): PayItem[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 40) return null;
  const out: PayItem[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') return null;
    const o = r as Record<string, unknown>;
    const name = String(o.name ?? o.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const price = Number(o.price ?? o.amount);
    const qty = Math.floor(Number(o.qty ?? o.quantity ?? 1));
    if (!name || !Number.isFinite(price) || price <= 0 || price > 500000 || !Number.isFinite(qty) || qty < 1 || qty > 999) return null;
    out.push({ name, price: Math.round(price * 100) / 100, qty });
  }
  const total = out.reduce((a, i) => a + i.price * i.qty, 0);
  return total > 0 && total < 1_000_000 ? out : null;
}

/**
 * Prices come from the visitor's browser, so they can be edited. Najm compares each line with the
 * published page: the item name and its price must both appear there. Orders that pass are marked
 * "matches your page"; others still go through but are flagged for the owner to review.
 */
export function matchesPage(items: PayItem[], html: string) {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, (m) => ' ' + m + ' ').replace(/<[^>]+>/g, ' ')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/,/g, '').replace(/\s+/g, ' ').toLowerCase();
  return items.every((i) => {
    const name = i.name.toLowerCase();
    const p = String(i.price).replace(/\.0+$/, '');
    return text.includes(name) && new RegExp(`(^|[^0-9.])${p.replace('.', '\\.')}(\\.0+)?([^0-9]|$)`).test(text);
  });
}

export function newRef() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(14));
  return 'nj' + Array.from(b, (x) => a[x % a.length]).join('');
}

export function phoneOk(p: string) {
  const d = p.replace(/[^\d+]/g, '');
  return /^\+?\d{9,15}$/.test(d) ? d : null;
}
