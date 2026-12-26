import { sbAnon } from '@/lib/supabase/server';
import { SITES_ORIGIN } from '@/lib/env';
import { allow, visitorKey, allowStrict } from '@/lib/rateLimit';
import { checkPrices, checkoutUrl, cleanItems, createIntention, itemKey, newRef, normName, phoneOk, type PayCustomer } from '@/lib/paymob';
import { stripeCheckout, sweepStripe } from '@/lib/stripePay';
import { paypalCheckout, sweepPaypal } from '@/lib/paypalPay';
import { quote, type Coupon, type StoreCfg } from '@/lib/store';
import { catalogCheck, readCatalog } from '@/lib/catalog';
import { afterEvent } from '@/lib/events';

export const maxDuration = 30;

const ERR: Record<string, string> = {
  OFF: 'الدفع الإلكتروني غير مفعّل في هذا الموقع. / Online payment is not enabled on this site.',
  COD_OFF: 'الدفع عند الاستلام غير متاح في هذا الموقع. / Cash on delivery is not available on this site.',
  ITEMS: 'تعذّر قراءة الطلب. / The order could not be read.',
  CUSTOMER: 'اكتب الاسم ورقم الهاتف. / Enter your name and phone number.',
  ADDRESS: 'اكتب عنوان التوصيل. / Enter the delivery address.',
  PRICE: 'سعر أحد المنتجات لا يطابق الصفحة. حدّث الصفحة وحاول مرة أخرى. / A price does not match the page. Refresh and try again.',
  STOCK: 'بعض المنتجات نفدت أو الكمية غير متاحة. / Some items are out of stock.',
  COUPON: 'كود الخصم غير صالح أو انتهى. / The discount code is not valid.',
  ZONE: 'اختر منطقة التوصيل. / Choose the delivery area.',
  MIN: 'الطلب أقل من الحد الأدنى. / The order is below the minimum.',
  RATE: 'طلبات كثيرة في وقت قصير، حاول بعد دقائق. / Too many orders, try again in a few minutes.',
  STRIPE_OFF: 'الدفع عبر Stripe غير متاح في هذا الموقع. / Stripe is not available on this site.',
  PAYPAL_OFF: 'الدفع عبر PayPal غير متاح في هذا الموقع. / PayPal is not available on this site.',
  CURRENCY: 'الدفع عبر Paymob متاح بالجنيه المصري فقط. / Paymob takes Egyptian pounds only.',
  PAYMOB: 'بوابة الدفع لا ترد الآن، حاول بعد قليل أو اطلب عبر واتساب. / The payment gateway is not responding, try again shortly.',
};
const fail = (code: string, status: number, extra: Record<string, unknown> = {}) => Response.json({ error: code, message: ERR[code] || ERR.PAYMOB, ...extra }, { status });

type Site = { project_id: string; html: string; name: string; store: (StoreCfg & { remind?: boolean }) | null; pay: boolean; stripe?: boolean; paypal?: boolean; currency?: string; coupon: Coupon; stock: Record<string, number> };

/** POST {items, customer, coupon?, zone?, method?: 'card' | 'stripe' | 'cod', action?: 'quote'}.
 *  quote: the amounts for this cart (nothing is saved). card: the Paymob checkout link. stripe: the owner's Stripe
 *  checkout link. cod: places a cash-on-delivery order. Items may carry a chosen option ("variant"). */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return fail('OFF', 503);
  const body = await req.json().catch(() => null) as { items?: unknown; customer?: Partial<PayCustomer> & { remind?: boolean }; coupon?: string; zone?: string; method?: string; action?: string } | null;
  const items = cleanItems(body?.items);
  if (!items) return fail('ITEMS', 400);
  const isQuote = body?.action === 'quote';
  const method = body?.method === 'cod' ? 'cod' : body?.method === 'stripe' ? 'stripe' : body?.method === 'paypal' ? 'paypal' : 'card';
  const couponAsked = String(body?.coupon || '').trim().toUpperCase().slice(0, 30);
  const zoneName = String(body?.zone || '').trim().slice(0, 60);
  if (!(await (isQuote ? allow : allowStrict)((isQuote ? 'quote:' : 'pay:') + visitorKey(req), 600, isQuote ? 60 : 8))) return fail('RATE', 429);

  const sb = sbAnon();
  const keyed = items.map((i) => ({ ...i, key: itemKey(i), base: normName(i.name).slice(0, 160) }));
  const { data: siteRaw, error: siteErr } = await sb.rpc('najm_store_site', { p_secret: secret, p_slug: slug, p_coupon: couponAsked || null, p_keys: keyed.map((i) => i.key) });
  // before schema v35: the old card-only checkout
  const site: Site | null = siteErr ? await legacySite(sb, secret, slug) : (siteRaw as Site | null);
  if (!site) return fail('OFF', 404);
  // Every line must match the owner's published page, so a visitor cannot change a price before paying.
  // Products the owner keeps in the catalogue (schema v89) are charged at the catalogue price; the rest follow the page.
  const cat = catalogCheck(items, readCatalog((await sb.rpc('najm_catalog_public', { p_slug: slug })).data));
  const check = cat.rest.length ? checkPrices(cat.rest, String(site.html || '')) : { ok: true, bad: [] as string[] };
  const badPrice = [...cat.bad, ...check.bad];
  if (badPrice.length) return fail('PRICE', 409, { items: badPrice.slice(0, 5) });
  const q = quote(items, site.store, site.coupon, couponAsked, zoneName);
  const out = keyed.filter((i) => site.stock?.[i.key] != null && site.stock[i.key] < i.qty).map((i) => i.name);
  if (isQuote) return Response.json({ ...q, stock: out, pay: site.pay, cod: !!site.store?.cod, stripe: !!site.stripe, paypal: !!site.paypal, currency: site.currency || 'EGP', remind: !!site.store?.remind }, { headers: { 'cache-control': 'no-store' } });

  if (method === 'card' && !site.pay) return fail((site.currency || 'EGP') !== 'EGP' ? 'CURRENCY' : 'OFF', 404);
  if (method === 'stripe' && !site.stripe) return fail('STRIPE_OFF', 404);
  if (method === 'paypal' && !site.paypal) return fail('PAYPAL_OFF', 404);
  if (method === 'cod' && !site.store?.cod) return fail('COD_OFF', 404);
  if (couponAsked && q.couponError) return fail('COUPON', 409, { reason: q.couponError });
  if (q.error) return fail(q.error, 409, q.error === 'MIN' ? { min: q.minOrder } : {});
  if (out.length) return fail('STOCK', 409, { items: out.slice(0, 5) });

  const c = body?.customer || {};
  const name = String(c.name || '').trim().slice(0, 80);
  const phone = phoneOk(String(c.phone || ''));
  if (name.length < 2 || !phone) return fail('CUSTOMER', 400);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.email || '')) ? String(c.email).slice(0, 120) : undefined;
  const customer: PayCustomer = { name, phone, email, address: c.address ? String(c.address).slice(0, 300) : undefined, notes: c.notes ? String(c.notes).slice(0, 500) : undefined };
  if (method === 'cod' && (customer.address || '').trim().length < 5) return fail('ADDRESS', 400);

  const ref = newRef();
  const amounts = { subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, tax: q.tax, total: q.total };
  const placed = siteErr
    ? await sb.rpc('najm_pay_create', { p_secret: secret, p_slug: slug, p_ref: ref, p_items: items, p_total: q.total, p_customer: customer, p_verified: true })
    : await sb.rpc('najm_store_place', { p_secret: secret, p_slug: slug, p_ref: ref, p_items: keyed, p_amounts: amounts, p_customer: body?.customer?.remind === true && site.store?.remind && email ? { ...customer, remind: 'true' } : customer, p_coupon: q.coupon, p_zone: q.zone, p_method: method, p_verified: true });
  if (placed.error) return fail('PAYMOB', 500);
  const pe = (placed.data as { error?: string; bad?: string[] } | null)?.error;
  if (pe === 'rate') return fail('RATE', 429);
  if (pe === 'stock') return fail('STOCK', 409, { items: (placed.data as { bad?: string[] }).bad || [] });
  if (pe === 'coupon') return fail('COUPON', 409);
  if (pe === 'cod_off') return fail('COD_OFF', 404);
  if (pe === 'stripe_off') return fail('STRIPE_OFF', 404);
  if (pe === 'paypal_off') return fail('PAYPAL_OFF', 404);
  if (pe === 'currency') return fail('CURRENCY', 409);

  // an online order holds its stock for 45 minutes while the visitor pays (schema v105); when the
  // provider will not open checkout, the hold ends now so the piece is free for the next visitor
  const release = async () => { try { await sb.rpc('najm_pay_release', { p_secret: secret, p_ref: ref }); } catch { /* the hold lapses on its own */ } };
  const origin = new URL(req.url).origin;
  const back = (/^https:\/\//.test(origin) ? origin : SITES_ORIGIN) + `/s/${slug}/order/${ref}`;
  if (method === 'cod') {
    // the owner's WhatsApp alert, webhooks and workflows, like any new order
    afterEvent(slug, 'order', { cod: true, ref, items, name, phone, email: email || null, address: customer.address, notes: customer.notes || null, zone: q.zone, coupon: q.coupon, discount: q.discount, shipping: q.shipping }, q.total);
    return Response.json({ ok: true, ref, total: q.total, order: back });
  }
  if (method === 'paypal') {
    const pp = await paypalCheckout({ projectId: site.project_id, ref, total: q.total, currency: site.currency || 'EGP', site: site.name, back });
    if (!pp.ok) { await release(); return Response.json({ error: pp.error, message: ERR.PAYMOB }, { status: 502 }); }
    // the owner's PayPal sandbox app: the order is a test, labelled and kept apart from real sales
    if (pp.sandbox) await sb.rpc('najm_pay_mark_test', { p_secret: secret, p_ref: ref });
    return Response.json({ ok: true, ref, total: q.total, url: pp.url, order: back });
  }
  if (method === 'stripe') {
    const st = await stripeCheckout({ projectId: site.project_id, ref, total: q.total, currency: site.currency || 'EGP', site: site.name, email, back });
    if (!st.ok) { await release(); return Response.json({ error: st.error, message: ERR.PAYMOB }, { status: 502 }); }
    // the owner's Stripe test key: the order is a test, labelled and kept apart from real sales (schema v59)
    if (/\/cs_test_/.test(st.url || '')) await sb.rpc('najm_pay_mark_test', { p_secret: secret, p_ref: ref });
    return Response.json({ ok: true, ref, total: q.total, url: st.url, order: back });
  }
  const full = await sb.rpc('najm_pay_site', { p_secret: secret, p_slug: slug });
  const keys = full.data as { secret_key: string; public_key: string; integration_ids: number[] } | null;
  if (!keys) { await release(); return fail('OFF', 404); }
  const it = await createIntention({
    secretKey: keys.secret_key, integrationIds: (keys.integration_ids || []).map(Number), ref, items, total: q.total, customer,
    notificationUrl: SITES_ORIGIN + '/api/pay/webhook', redirectionUrl: back,
  });
  if (!it.ok) { await release(); return Response.json({ error: it.error, message: ERR.PAYMOB }, { status: 502 }); }
  if (/_sk_test_/.test(keys.secret_key || '')) await sb.rpc('najm_pay_mark_test', { p_secret: secret, p_ref: ref });
  await sb.rpc('najm_pay_set_intention', { p_secret: secret, p_ref: ref, p_intention: it.id, ...(it.orderId ? { p_order: it.orderId } : {}) });
  return Response.json({ ok: true, ref, total: q.total, url: checkoutUrl(keys.public_key, it.clientSecret), order: back });
}

async function legacySite(sb: ReturnType<typeof sbAnon>, secret: string, slug: string): Promise<Site | null> {
  const { data } = await sb.rpc('najm_pay_site', { p_secret: secret, p_slug: slug });
  return data ? { project_id: data.project_id, html: data.html, name: data.name, store: null, pay: true, coupon: null, stock: {} } : null;
}

/** GET ?ref=: the order status for the customer's order page. */
export async function GET(req: Request) {
  const ref = new URL(req.url).searchParams.get('ref') || '';
  if (!/^nj[a-z0-9]{10,20}$/.test(ref)) return Response.json({ error: 'REF' }, { status: 400 });
  let { data } = await sbAnon().rpc('najm_pay_status', { p_ref: ref });
  if (!data) return Response.json({ error: 'NONE' }, { status: 404 });
  // a Stripe order still waiting: ask Stripe now and then while the customer's page polls
  if (data.status === 'pending' && data.method === 'stripe' && (await allow('sx:' + ref, 60, 6))) {
    if (await sweepStripe(ref)) data = (await sbAnon().rpc('najm_pay_status', { p_ref: ref })).data || data;
  }
  if (data.status === 'pending' && data.method === 'paypal' && (await allow('pp:' + ref, 60, 6))) {
    if (await sweepPaypal(ref)) data = (await sbAnon().rpc('najm_pay_status', { p_ref: ref })).data || data;
  }
  return Response.json(data, { headers: { 'cache-control': 'no-store' } });
}
