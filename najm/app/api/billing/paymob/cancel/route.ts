import { sbServer, sbAnon } from '@/lib/supabase/server';
import { authToken, billingKeys, cancelSubscription } from '@/lib/paymobBilling';

export const dynamic = 'force-dynamic';

// Stops the customer's monthly Paymob renewal. The plan stays active until its current end date.
export async function POST() {
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  if (!u.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const sec = process.env.NAJM_CRON_SECRET || '';
  const { data: sub } = await sbAnon().rpc('najm_paymob_sub_of', { p_secret: sec, p_user: u.user.id });
  if (!sub) return Response.json({ error: 'NO_SUBSCRIPTION' }, { status: 404 });
  const token = await authToken(billingKeys().apiKey);
  if (!token) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  if (!(await cancelSubscription(token, String(sub)))) return Response.json({ error: 'PAYMOB' }, { status: 502 });
  await sbAnon().rpc('najm_paymob_sub_state', { p_secret: sec, p_sub: String(sub), p_state: 'canceled' });
  return Response.json({ ok: true });
}
