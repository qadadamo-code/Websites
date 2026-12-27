import { sbServer } from '@/lib/supabase/server';
import { authToken, billingKeys, createPlan } from '@/lib/paymobBilling';

export const dynamic = 'force-dynamic';

// One-time setup for the owner: creates the four monthly subscription plans in Paymob at today's prices and
// returns the value for NEXT_PUBLIC_PAYMOB_SUB_PLANS. Needs PAYMOB_API_KEY and PAYMOB_MOTO_INTEGRATION.
export async function POST(req: Request) {
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  if (!u.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: me } = await s.from('najm_profiles').select('is_admin,admin_role').eq('id', u.user.id).maybeSingle();
  if (!me?.is_admin || (me.admin_role && me.admin_role !== 'owner')) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
  const k = billingKeys();
  if (!k.apiKey || !k.moto) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  const token = await authToken(k.apiKey);
  if (!token) return Response.json({ error: 'KEYS' }, { status: 502 });
  const { data: doc } = await s.rpc('najm_price_doc');
  const price = (p: string) => Number(p === 'wa' ? doc?.wa?.price : doc?.plans?.[p]?.price) || 0;
  const webhookUrl = new URL('/api/billing/paymob/webhook', req.url).toString();
  const made: string[] = []; const failed: Record<string, string> = {};
  for (const [plan, name] of [['start', 'Najm Start monthly'], ['pro', 'Najm Pro monthly'], ['business', 'Najm Business monthly'], ['wa', 'Najm WhatsApp add-on monthly']] as const) {
    const egp = price(plan);
    if (!egp) { failed[plan] = 'no price'; continue; }
    const r = await createPlan(token, { name, amountCents: egp * 100, integration: k.moto, webhookUrl });
    if (r.ok) made.push(`${plan}:${r.id}`); else failed[plan] = r.error;
  }
  return Response.json({ NEXT_PUBLIC_PAYMOB_SUB_PLANS: made.join(','), failed });
}
