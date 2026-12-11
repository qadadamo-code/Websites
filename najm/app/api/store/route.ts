import { sbServer } from '@/lib/supabase/server';
import { normName, pagePrices } from '@/lib/paymob';

export const dynamic = 'force-dynamic';

/** GET ?project=: the products and prices the published page declares, so the owner can fill stock in one step. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('project') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner,html').eq('id', id).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== auth.user.id && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  const names = new Map<string, { name: string; price: number }>();
  // keep the name as written on the page when we can find it, otherwise the normalized key
  const text = String(p.html || '');
  for (const [key, prices] of pagePrices(text)) {
    const m = text.match(new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    names.set(key, { name: m ? m[0] : key, price: Math.min(...Array.from(prices)) / 100 });
  }
  return Response.json({ products: Array.from(names, ([key, v]) => ({ key: normName(key), ...v })).slice(0, 300) }, { headers: { 'cache-control': 'no-store' } });
}
