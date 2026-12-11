import { sbAnon } from '@/lib/supabase/server';
import { SITES_ORIGIN } from '@/lib/env';
import { allow, visitorKey } from '@/lib/rateLimit';
import { checkPrices, checkoutUrl, cleanItems, createIntention, newRef, phoneOk, type PayCustomer } from '@/lib/paymob';

export const maxDuration = 30;

const ERR: Record<string, string> = {
  OFF: 'الدفع الإلكتروني غير مفعّل في هذا الموقع. / Online payment is not enabled on this site.',
  ITEMS: 'تعذّر قراءة الطلب. / The order could not be read.',
  CUSTOMER: 'اكتب الاسم ورقم الهاتف. / Enter your name and phone number.',
  PRICE: 'سعر أحد المنتجات لا يطابق الصفحة. حدّث الصفحة وحاول مرة أخرى. / A price does not match the page. Refresh and try again.',
  RATE: 'طلبات كثيرة في وقت قصير، حاول بعد دقائق. / Too many orders, try again in a few minutes.',
  PAYMOB: 'بوابة الدفع لا ترد الآن، حاول بعد قليل أو اطلب عبر واتساب. / The payment gateway is not responding, try again shortly.',
};

/** POST: a visitor starts paying for a cart. Returns the Paymob checkout link and the order reference. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return Response.json({ error: 'OFF', message: ERR.OFF }, { status: 503 });
  const body = await req.json().catch(() => null) as { items?: unknown; customer?: Partial<PayCustomer> } | null;
  const items = cleanItems(body?.items);
  if (!items) return Response.json({ error: 'ITEMS', message: ERR.ITEMS }, { status: 400 });
  const c = body?.customer || {};
  const name = String(c.name || '').trim().slice(0, 80);
  const phone = phoneOk(String(c.phone || ''));
  if (name.length < 2 || !phone) return Response.json({ error: 'CUSTOMER', message: ERR.CUSTOMER }, { status: 400 });
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.email || '')) ? String(c.email).slice(0, 120) : undefined;
  const customer: PayCustomer = { name, phone, email, address: c.address ? String(c.address).slice(0, 300) : undefined, notes: c.notes ? String(c.notes).slice(0, 500) : undefined };

  // One visitor can start 8 checkouts in 10 minutes, so nobody can use up a site's order limit.
  if (!(await allow('pay:' + visitorKey(req), 600, 8))) return Response.json({ error: 'RATE', message: ERR.RATE }, { status: 429 });
  const sb = sbAnon();
  const { data: site } = await sb.rpc('najm_pay_site', { p_secret: secret, p_slug: slug });
  if (!site) return Response.json({ error: 'OFF', message: ERR.OFF }, { status: 404 });
  // Every line must match the owner's published page, so a visitor cannot change a price before paying.
  const check = checkPrices(items, String(site.html || ''));
  if (!check.ok) return Response.json({ error: 'PRICE', message: ERR.PRICE, items: check.bad.slice(0, 5) }, { status: 409 });
  const total = Math.round(items.reduce((a, i) => a + i.price * i.qty, 0) * 100) / 100;
  const ref = newRef();
  const verified = true;
  const { data: made, error } = await sb.rpc('najm_pay_create', { p_secret: secret, p_slug: slug, p_ref: ref, p_items: items, p_total: total, p_customer: customer, p_verified: verified });
  if (error) return Response.json({ error: 'PAYMOB', message: ERR.PAYMOB }, { status: 500 });
  if (made?.error === 'rate') return Response.json({ error: 'RATE', message: ERR.RATE }, { status: 429 });

  const origin = new URL(req.url).origin;
  const back = (/^https:\/\//.test(origin) ? origin : SITES_ORIGIN) + `/s/${slug}/order/${ref}`;
  const it = await createIntention({
    secretKey: site.secret_key, integrationIds: (site.integration_ids || []).map(Number), ref, items, total, customer,
    notificationUrl: SITES_ORIGIN + '/api/pay/webhook', redirectionUrl: back,
  });
  if (!it.ok) return Response.json({ error: it.error, message: ERR.PAYMOB }, { status: 502 });
  await sb.rpc('najm_pay_set_intention', { p_secret: secret, p_ref: ref, p_intention: it.id, ...(it.orderId ? { p_order: it.orderId } : {}) });
  return Response.json({ ok: true, ref, total, url: checkoutUrl(site.public_key, it.clientSecret), order: back });
}

/** GET ?ref=: the order status for the customer's order page. */
export async function GET(req: Request) {
  const ref = new URL(req.url).searchParams.get('ref') || '';
  if (!/^nj[a-z0-9]{10,20}$/.test(ref)) return Response.json({ error: 'REF' }, { status: 400 });
  const { data } = await sbAnon().rpc('najm_pay_status', { p_ref: ref });
  if (!data) return Response.json({ error: 'NONE' }, { status: 404 });
  return Response.json(data, { headers: { 'cache-control': 'no-store' } });
}
