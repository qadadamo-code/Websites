import { createHmac, timingSafeEqual } from 'node:crypto';

// Paymob (Egypt) for payments inside published sites. Each site owner uses their own Paymob account:
// the secret key creates a payment intention, the public key opens Paymob's hosted checkout,
// and the HMAC secret proves that a callback really came from Paymob.
export const PAYMOB_API = 'https://accept.paymob.com/v1/intention/';
export const PAYMOB_CHECKOUT = 'https://eg.checkout.paymob.com/';

export type PayItem = { name: string; price: number; qty: number; variant?: string };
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
    // Paymob wants the lines to add up to the amount; with a discount, delivery or added tax the order goes as one line.
    items: o.items.reduce((a, i) => a + Math.round(i.price * 100) * i.qty, 0) === Math.round(o.total * 100)
      ? o.items.map((i) => ({ name: i.name.slice(0, 50), amount: Math.round(i.price * 100), quantity: i.qty }))
      : [{ name: ('Order ' + o.ref.slice(2, 10).toUpperCase()).slice(0, 50), amount: Math.round(o.total * 100), quantity: 1 }],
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
    // a chosen option (size, colour) travels with the line and gets its own stock row
    const variant = String(o.variant ?? o.option ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    out.push(variant ? { name, price: Math.round(price * 100) / 100, qty, variant } : { name, price: Math.round(price * 100) / 100, qty });
  }
  const total = out.reduce((a, i) => a + i.price * i.qty, 0);
  return total > 0 && total < 1_000_000 ? out : null;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const digits = (t: string) => t.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
const unent = (t: string) => t.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** Item names are compared without case, extra spaces or the Arabic stretch letter. */
export const normName = (t: string) => digits(unent(String(t || ''))).replace(/\u0640/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const cents = (n: unknown) => { const v = Number(digits(String(n ?? '')).replace(/[^\d.]/g, '')); return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : 0; };

/**
 * The price list the owner published: every name and price that the page itself declares.
 * Sources, all inside the published HTML (which only the owner can change):
 * - pay buttons: data-najm-pay with data-name + data-price, or data-items='[...]';
 * - an optional <script type="application/json" id="najm-prices">[{"name","price"}]</script> list;
 * - product lists in the page's own scripts, written as {name: "...", price: 120}.
 */
export function pagePrices(html: string) {
  const map = new Map<string, Set<number>>();
  const add = (name: unknown, price: unknown) => {
    const n = normName(String(name ?? '')); const c = cents(price);
    if (!n || !c || n.length > 160) return;
    if (!map.has(n)) map.set(n, new Set());
    map.get(n)!.add(c);
  };
  const addList = (raw: string) => {
    try {
      const a = JSON.parse(unent(raw));
      for (const o of Array.isArray(a) ? a : []) if (o && typeof o === 'object') add(o.name ?? o.title, o.price ?? o.amount);
    } catch { /* not a list */ }
  };
  for (const tag of html.match(/<[a-z][^>]*\bdata-najm-pay\b[^>]*>/gi) || []) {
    const attr = (k: string) => { const m = tag.match(new RegExp(`\\b${k}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')); return m ? (m[2] ?? m[3] ?? '') : null; };
    const items = attr('data-items');
    if (items) addList(items); else add(attr('data-name'), attr('data-price'));
  }
  const listTag = html.match(/<script[^>]*\bid\s*=\s*["']najm-prices["'][^>]*>([\s\S]*?)<\/script>/i);
  if (listTag) addList(listTag[1]);
  for (const sc of html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []) {
    const re = /["']?(?:name|title)["']?\s*:\s*(["'`])((?:(?!\1)[^\\\n]){1,160})\1[^{}]{0,300}?["']?(?:price|amount)["']?\s*:\s*["']?([0-9٠-٩][0-9٠-٩.]*)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(sc))) add(m[2], m[3]);
  }
  return map;
}

/**
 * Prices come from the visitor's browser, so they can be edited. Every line must match the owner's
 * published page before Najm asks Paymob for a payment: a name from the page's price list with one of
 * its listed prices, or, for names the list does not hold, the name written on the page with that
 * price close to it. Lines that match neither stop the checkout.
 */
export function checkPrices(items: PayItem[], html: string): { ok: boolean; bad: string[] } {
  const list = pagePrices(html);
  const text = digits(unent(html.replace(/<script[\s\S]*?<\/script>/gi, (m) => ' ' + m + ' ').replace(/<[^>]+>/g, ' ')))
    .replace(/\u0640/g, '').replace(/,/g, '').replace(/\s+/g, ' ').toLowerCase();
  const bad: string[] = [];
  for (const i of items) {
    const n = normName(i.name); const c = Math.round(i.price * 100);
    // an option may carry its own price on the page ("Hoodie / XL"); otherwise the product's price applies
    const own = i.variant ? list.get(normName(i.name + ' / ' + i.variant)) : undefined;
    if (own) { if (!own.has(c)) bad.push(i.name); continue; }
    const listed = list.get(n);
    if (listed) { if (!listed.has(c)) bad.push(i.name); continue; }
    // Not in the list: the name must be on the page with this price within about 160 characters of it.
    const p = String(i.price).replace(/\.0+$/, '').replace('.', '\\.');
    const near = new RegExp(`(^|[^0-9.])${p}(\\.0+)?([^0-9]|$)`);
    let at = text.indexOf(n), hit = false;
    while (at >= 0 && !hit) {
      if (near.test(text.slice(Math.max(0, at - 160), at + n.length + 160))) hit = true;
      at = text.indexOf(n, at + 1);
    }
    if (!hit) bad.push(i.name);
  }
  return { ok: bad.length === 0, bad };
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

/** The stock key of a line: the product, or the product and its option ("hoodie / red l"). */
export const itemKey = (i: { name: string; variant?: string }) => normName(i.variant ? `${i.name} / ${i.variant}` : i.name).slice(0, 160);
