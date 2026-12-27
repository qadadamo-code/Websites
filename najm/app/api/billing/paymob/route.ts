import { sbServer, sbAnon } from '@/lib/supabase/server';
import { checkoutUrl } from '@/lib/paymob';
import { billingKeys, billingReady, createBillingIntention } from '@/lib/paymobBilling';
import { subPlanFor, validItems } from '@/lib/paymobPlans';

export const dynamic = 'force-dynamic';

const NAMES: Record<string, string> = { start: 'Najm Start', pro: 'Najm Pro', business: 'Najm Business', wa: 'Najm WhatsApp add-on', pack: 'Najm star pack' };

// Starts a Paymob checkout for Najm's own plans. Prices come from the database (najm_paymob_start), never from the browser.
export async function POST(req: Request) {
  if (!billingReady()) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  if (!u.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const items = validItems(body?.items);
  if (!items) return Response.json({ error: 'ITEMS' }, { status: 400 });
  const coupon = typeof body?.coupon === 'string' ? body.coupon.trim().toUpperCase().slice(0, 40) || null : null;

  const started = await s.rpc('najm_paymob_start', { p_items: items, p_coupon: coupon });
  if (started.error) {
    const m = started.error.message || '';
    const code = ['PRICE_CHANGED', 'INVALID', 'EXPIRED', 'USED_UP', 'ALREADY', 'ITEMS', 'PLAN'].find((c) => m.includes(c)) || 'START';
    return Response.json({ error: code }, { status: 400 });
  }
  const ids: string[] = (started.data?.ids || []).map(String);
  const { data: rows } = await s.from('najm_payments').select('id,plan,amount_egp').in('id', ids);
  if (!rows?.length || rows.length !== ids.length) return Response.json({ error: 'START' }, { status: 500 });
  const { data: prof } = await s.from('najm_profiles').select('full_name,phone').eq('id', u.user.id).maybeSingle();

  const k = billingKeys();
  const subPlanId = subPlanFor(items, coupon);
  const origin = new URL(req.url).origin;
  const done = new URL('/billing/done', origin);
  const main = items.find((x) => x.plan !== 'wa') || items[0];
  done.searchParams.set('plan', main.plan); done.searchParams.set('paid', 'paymob'); done.searchParams.set('ids', ids.join(','));
  if (items.length === 2) done.searchParams.set('wa', '1');
  const made = await createBillingIntention({
    secretKey: k.secret,
    // a subscription saves the card, so it is paid by card only; one-time payments may also use a wallet
    integrations: subPlanId || !k.wallet ? [k.card] : [k.card, k.wallet],
    ref: ids[0],
    lines: rows.map((r) => ({ name: NAMES[r.plan] || 'Najm', amount: r.amount_egp })),
    customer: { name: prof?.full_name || '', email: u.user.email || '', phone: prof?.phone || '' },
    notificationUrl: origin + '/api/billing/paymob/webhook',
    redirectionUrl: done.toString(),
    subPlanId,
  });
  if (!made.ok) return Response.json({ error: made.error }, { status: 502 });
  const at = await sbAnon().rpc('najm_paymob_attach', { p_secret: process.env.NAJM_CRON_SECRET || '', p_ids: ids, p_order: made.orderId });
  if (at.error || !at.data) return Response.json({ error: 'START' }, { status: 500 });
  return Response.json({ url: checkoutUrl(k.pub, made.clientSecret), ids, renews: !!subPlanId });
}
