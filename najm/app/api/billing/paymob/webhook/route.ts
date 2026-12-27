import { sbAnon } from '@/lib/supabase/server';
import { verifyCallback } from '@/lib/paymob';
import { authToken, billingKeys, subscriptionByTransaction, verifySubscription } from '@/lib/paymobBilling';
import { adminMail, mailReady } from '@/lib/mail';

export const dynamic = 'force-dynamic';

const secret = () => process.env.NAJM_CRON_SECRET || '';
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

// Paymob calls this for every transaction of a Najm checkout (signed with HMAC in the query) and for
// subscription events (signed with HMAC in the body). Nothing is granted without a valid signature.
export async function POST(req: Request) {
  const k = billingKeys();
  if (!k.hmac) return new Response('not configured', { status: 503 });
  let body: any; try { body = await req.json(); } catch { return new Response('bad json', { status: 400 }); }

  if (body && body.subscription_data && body.trigger_type) {
    if (!verifySubscription(body, k.hmac)) return new Response('bad signature', { status: 401 });
    const d = body.subscription_data;
    const r = await sbAnon().rpc('najm_paymob_sub_event', {
      p_secret: secret(), p_event: String(body.paymob_request_id || `${body.trigger_type}:${d.id}:${d.next_billing || ''}:${d.updated_at || ''}`),
      p_trigger: String(body.trigger_type), p_sub: String(d.id), p_initial_txn: d.initial_transaction ? String(d.initial_transaction) : null,
      p_amount_cents: Number(d.amount_cents || 0), p_state: d.state ? String(d.state) : null, p_next: day(d.next_billing),
    });
    if (r.error) { console.error('paymob sub', r.error.message); return new Response('db error', { status: 500 }); }
    if (r.data === 'renewed' && mailReady()) await adminMail('تجديد اشتراك نجم عبر Paymob', [['الاشتراك', String(d.id)], ['المبلغ', (Number(d.amount_cents || 0) / 100).toFixed(2) + ' EGP']]);
    return Response.json({ ok: true, result: r.data });
  }

  const obj = body?.obj;
  const hmac = new URL(req.url).searchParams.get('hmac') || '';
  if (!obj || typeof obj !== 'object' || !verifyCallback(obj, hmac, k.hmac)) return new Response('bad signature', { status: 401 });
  if (body.type && body.type !== 'TRANSACTION') return Response.json({ ok: true, ignored: body.type });
  const order = obj.order && typeof obj.order === 'object' ? String(obj.order.id ?? '') : String(obj.order ?? '');
  const txn = String(obj.id ?? '');
  const success = obj.success === true && !obj.pending && !obj.is_voided && !obj.is_refunded && !obj.error_occured;
  const r = await sbAnon().rpc('najm_paymob_apply', { p_secret: secret(), p_order: order, p_txn: txn, p_amount_cents: Number(obj.amount_cents || 0), p_success: success });
  if (r.error) { console.error('paymob apply', r.error.message); return new Response('db error', { status: 500 }); }
  if (r.data === 'mismatch' && mailReady()) await adminMail('دفعة Paymob بمبلغ غير مطابق', [['الطلب في Paymob', order], ['العملية', txn], ['المبلغ', (Number(obj.amount_cents || 0) / 100).toFixed(2) + ' EGP']]);
  if (r.data === 'applied') {
    // a monthly plan bought alone is a subscription: link it to the customer now, so later charges renew the plan
    const token = await authToken(k.apiKey);
    const sub = token ? await subscriptionByTransaction(token, txn) : null;
    if (sub?.id) {
      await sbAnon().rpc('najm_paymob_sub_event', { p_secret: secret(), p_event: `link:${sub.id}`, p_trigger: 'linked', p_sub: String(sub.id), p_initial_txn: txn,
        p_amount_cents: Number(sub.amount_cents || 0), p_state: sub.state || 'active', p_next: day(sub.next_billing) });
    }
    if (mailReady()) await adminMail('دفعة جديدة لنجم عبر Paymob', [['العملية', txn], ['المبلغ', (Number(obj.amount_cents || 0) / 100).toFixed(2) + ' EGP'], ['اشتراك متجدد', sub?.id ? 'نعم' : 'لا']]);
  }
  return Response.json({ ok: true, result: r.data });
}
