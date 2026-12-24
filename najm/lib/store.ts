// NAJM store math: one place that turns a cart into amounts (subtotal, coupon discount, delivery, tax, total).
// The server runs it on prices already checked against the owner's page; the database then re-checks stock and
// coupon limits when the order is placed.

export type Zone = { name: string; fee: number; free_over?: number | null };
export type StoreCfg = { cod: boolean; tax_rate: number; tax_included: boolean; min_order: number; zones: Zone[] } | null;
export type Coupon = { id: number; code: string; kind: 'percent' | 'fixed' | 'shipping'; value: number; min_total: number; max_uses: number | null; used: number;
  once_per_phone: boolean; starts_at: string | null; ends_at: string | null; enabled: boolean } | null;
export type Amounts = { subtotal: number; discount: number; shipping: number; tax: number; total: number };
export type Quote = Amounts & { coupon: string | null; couponError: string | null; zone: string | null; error: 'ZONE' | 'MIN' | null; minOrder: number; zones: Zone[] };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function cleanZones(raw: unknown): Zone[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 40).map((z): Zone | null => {
    const o = (z || {}) as Record<string, unknown>;
    const name = String(o.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const fee = Number(o.fee), free = o.free_over == null || o.free_over === '' ? null : Number(o.free_over);
    if (!name || !Number.isFinite(fee) || fee < 0 || fee > 100000) return null;
    return { name, fee: r2(fee), free_over: free != null && Number.isFinite(free) && free > 0 ? r2(free) : null };
  }).filter((z): z is Zone => !!z);
}

export function couponProblem(c: Coupon, subtotal: number, now = Date.now()): string | null {
  if (!c || !c.enabled) return 'INVALID';
  if (c.starts_at && now < Date.parse(c.starts_at)) return 'NOT_STARTED';
  if (c.ends_at && now > Date.parse(c.ends_at)) return 'EXPIRED';
  if (c.max_uses != null && c.used >= c.max_uses) return 'USED_UP';
  if (subtotal < Number(c.min_total || 0)) return 'MIN_TOTAL';
  return null;
}

export function quote(items: { price: number; qty: number }[], store: StoreCfg, coupon: Coupon, couponAsked: string, zoneName: string, now = Date.now()): Quote {
  const subtotal = r2(items.reduce((a, i) => a + i.price * i.qty, 0));
  const zones = cleanZones(store?.zones);
  let discount = 0, freeShip = false, couponError: string | null = null, code: string | null = null;
  if (couponAsked.trim()) {
    couponError = coupon ? couponProblem(coupon, subtotal, now) : 'INVALID';
    if (!couponError && coupon) {
      code = coupon.code;
      if (coupon.kind === 'percent') discount = r2(subtotal * Math.min(Number(coupon.value), 100) / 100);
      else if (coupon.kind === 'fixed') discount = r2(Math.min(Number(coupon.value), subtotal));
      else freeShip = true;
    }
  }
  const after = r2(subtotal - discount);
  let shipping = 0, zone: string | null = null, error: Quote['error'] = null;
  if (zones.length) {
    const z = zones.find((x) => x.name === zoneName);
    if (!z) error = 'ZONE';
    else { zone = z.name; shipping = freeShip || (z.free_over && after >= z.free_over) ? 0 : z.fee; }
  }
  const minOrder = Number(store?.min_order || 0);
  if (!error && minOrder > 0 && subtotal < minOrder) error = 'MIN';
  const rate = Math.max(0, Math.min(Number(store?.tax_rate || 0), 30));
  const included = store?.tax_included !== false;
  const tax = rate ? r2(included ? after * rate / (100 + rate) : after * rate / 100) : 0;
  const total = r2(after + shipping + (included ? 0 : tax));
  return { subtotal, discount, shipping, tax, total, coupon: code, couponError, zone, error, minOrder, zones };
}

/** What a return is worth by default: the returned lines at the price the customer really paid for them, so an
 *  order discount is shared out over its lines in proportion (a 120 notebook bought with 20% off returns 96).
 *  Delivery is not part of it. Without the order, or without a discount, it is the plain line total. */
export function returnOwed(items: { price: number; qty: number }[], order?: { items: { price: number; qty: number }[]; discount?: number | null } | null): number {
  const sum = (a: { price: number; qty: number }[]) => a.reduce((x, i) => x + Number(i.price || 0) * Number(i.qty || 0), 0);
  const gross = sum(items || []);
  const sub = order ? sum(order.items || []) : 0, disc = Number(order?.discount || 0);
  if (!(sub > 0) || !(disc > 0) || disc >= sub) return Math.round(gross * 100) / 100;
  return Math.round(gross * (1 - disc / sub) * 100) / 100;
}
