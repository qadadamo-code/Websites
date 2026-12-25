import { sbServer } from '@/lib/supabase/server';
import { PADDLE_API } from '@/lib/paddle';

export const dynamic = 'force-dynamic';

// Returns a one-time Paddle customer-portal link (update card, cancel, invoices).
export async function POST() {
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  if (!u.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_profiles').select('paddle_customer_id,paddle_subscription_id').eq('id', u.user.id).single();
  if (!p?.paddle_customer_id) return Response.json({ error: 'NO_SUBSCRIPTION' }, { status: 404 });
  const key = process.env.PADDLE_API_KEY;
  if (!key) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  const r = await fetch(`${PADDLE_API}/customers/${encodeURIComponent(p.paddle_customer_id)}/portal-sessions`, {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(p.paddle_subscription_id ? { subscription_ids: [p.paddle_subscription_id] } : {}),
  });
  const j = await r.json().catch(() => null);
  const url = j?.data?.urls?.general?.overview;
  if (!r.ok || !url) return Response.json({ error: 'PADDLE', detail: j?.error?.detail }, { status: 502 });
  return Response.json({ url });
}
