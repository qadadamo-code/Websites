import crypto from 'node:crypto';
import { sbAnon } from '@/lib/supabase/server';
import { planForPrice } from '@/lib/paddle';
import { PLANS } from '@/lib/plans';

export const dynamic = 'force-dynamic';

// Paddle-Signature: "ts=1671552777;h1=<hex hmac-sha256 of `${ts}:${rawBody}`>"
function verify(raw: string, header: string | null, secret: string) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(';').map((p) => p.split('=') as [string, string]));
  const ts = parts.ts; const h1 = parts.h1;
  if (!ts || !h1) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // replay window 5 min
  const mac = crypto.createHmac('sha256', secret).update(`${ts}:${raw}`).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(mac, 'hex'), Buffer.from(h1, 'hex')); } catch { return false; }
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verify(raw, req.headers.get('paddle-signature'), process.env.PADDLE_WEBHOOK_SECRET || '')) return new Response('bad signature', { status: 401 });
  let ev: any; try { ev = JSON.parse(raw); } catch { return new Response('bad json', { status: 400 }); }
  const type: string = ev.event_type || '';
  const d = ev.data || {};
  const handled = ['transaction.completed', 'subscription.created', 'subscription.updated', 'subscription.canceled', 'subscription.past_due', 'subscription.paused', 'subscription.resumed', 'subscription.activated'];
  if (!handled.includes(type)) return Response.json({ ok: true, ignored: type });

  const isTxn = type.startsWith('transaction.');
  const priceId = d.items?.[0]?.price?.id || d.items?.[0]?.price_id || null;
  const plan = planForPrice(priceId);
  const uid = typeof d.custom_data?.uid === 'string' && /^[0-9a-f-]{36}$/i.test(d.custom_data.uid) ? d.custom_data.uid : null;
  const credits = PLANS.find((p) => p.id === plan)?.credits || 0;
  // amount in major units of the checkout currency (kept as int for the payments log)
  const total = Number(d.details?.totals?.grand_total || d.details?.totals?.total || 0);
  const amount = total ? Math.round(total / 100) : 0;

  const { data, error } = await sbAnon().rpc('najm_paddle_apply', {
    p_secret: process.env.NAJM_CRON_SECRET || '',
    p_event_id: ev.event_id || `${type}:${d.id}`,
    p_type: type,
    p_user: uid,
    p_plan: plan,
    p_credits: credits,
    p_sub: isTxn ? d.subscription_id || null : d.id || null,
    p_customer: d.customer_id || null,
    p_status: isTxn ? null : d.status || null,
    p_amount: amount,
    p_ref: isTxn ? `${d.id}${d.currency_code ? ' ' + d.currency_code : ''}` : null,
  });
  if (error) { console.error('paddle webhook', type, error.message); return new Response('db error', { status: 500 }); }
  return Response.json({ ok: true, result: data });
}
