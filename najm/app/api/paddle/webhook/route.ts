import crypto from 'node:crypto';
import { adminMail, mailReady } from '@/lib/mail';
import { sbAnon } from '@/lib/supabase/server';
import { PADDLE_ENV, planForPrice } from '@/lib/paddle';
import { effectivePlans } from '@/lib/planOverride';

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
  // Sandbox checkouts are paid with Paddle's public test cards. While this deployment runs in sandbox mode they grant
  // nothing, except for the user ids listed in PADDLE_SANDBOX_UIDS (comma-separated; empty or unset = none).
  // Answered with 200 so Paddle does not retry.
  if (PADDLE_ENV === 'sandbox') {
    const testers = (process.env.PADDLE_SANDBOX_UIDS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const who = typeof d.custom_data?.uid === 'string' ? d.custom_data.uid.trim().toLowerCase() : '';
    if (!who || !testers.includes(who)) return Response.json({ ok: true, ignored: 'sandbox' });
  }
  const handled = ['transaction.completed', 'subscription.created', 'subscription.updated', 'subscription.canceled', 'subscription.past_due', 'subscription.paused', 'subscription.resumed', 'subscription.activated'];
  if (!handled.includes(type)) return Response.json({ ok: true, ignored: type });

  const isTxn = type.startsWith('transaction.');
  // A checkout can hold a main plan plus the WhatsApp add-on: every known item is applied on its own.
  const all: { plan: string; total: number }[] = (Array.isArray(d.items) ? d.items : []).map((it: any, i: number) => {
    const pid = it?.price?.id || it?.price_id || null;
    const line = (d.details?.line_items || []).find((l: any) => l?.price_id === pid) || d.details?.line_items?.[i];
    return { plan: planForPrice(pid), total: Number(line?.totals?.total || 0) };
  }).filter((x: { plan: string | null }) => !!x.plan);
  const uid = typeof d.custom_data?.uid === 'string' && /^[0-9a-f-]{36}$/i.test(d.custom_data.uid) ? d.custom_data.uid : null;
  const grand = Number(d.details?.totals?.grand_total || d.details?.totals?.total || 0);
  // subscription status events describe the subscription as a whole: report them once, against the main plan when there is one
  const list = isTxn ? all : [all.find((x) => x.plan !== 'wa') || all[0]].filter(Boolean);
  if (!list.length) list.push({ plan: null as unknown as string, total: 0 });
  const baseId = ev.event_id || `${type}:${d.id}`;
  // stars per plan follow the admin override (the card price itself is fixed in Paddle)
  const { PLANS } = effectivePlans(await sbAnon().rpc('najm_plans_public').then((r) => (r.error ? null : r.data), () => null));
  let data: unknown = null;
  for (let i = 0; i < list.length; i++) {
    const { plan, total } = list[i];
    const cents = list.length === 1 ? grand || total : total;
    const r = await sbAnon().rpc('najm_paddle_apply', {
      p_secret: process.env.NAJM_CRON_SECRET || '',
      p_event_id: i === 0 ? baseId : `${baseId}:${plan}`,
      p_type: type,
      p_user: uid,
      p_plan: plan,
      p_credits: PLANS.find((p) => p.id === plan)?.credits || 0,
      p_sub: isTxn ? d.subscription_id || null : d.id || null,
      p_customer: d.customer_id || null,
      p_status: isTxn ? null : d.status || null,
      p_amount: cents ? Math.round(cents / 100) : 0, // major units of the checkout currency, int for the payments log
      p_ref: isTxn ? `${d.id}${d.currency_code ? ' ' + d.currency_code : ''}` : null,
    });
    if (r.error) { console.error('paddle webhook', type, r.error.message); return new Response('db error', { status: 500 }); }
    data = r.data;
  }
  if (isTxn && mailReady()) await adminMail('اشتراك جديد بالبطاقة عبر Paddle', [['المستخدم', String(uid)], ['الباقات', list.map((x) => x.plan).join(' + ')], ['المبلغ', (grand ? (grand / 100).toFixed(2) : '-') + ' ' + (d.currency_code || '')], ['المعاملة', String(d.id || '-')]]);
  return Response.json({ ok: true, result: data });
}
