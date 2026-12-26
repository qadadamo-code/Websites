import { sbServer } from '@/lib/supabase/server';
import { normName, pagePrices } from '@/lib/paymob';
import { cleanProduct, parseProductsCsv, seedFromPage, dropTranslations, pageLang } from '@/lib/catalog';
import { allowStrict } from '@/lib/rateLimit';
import { profitOf, type ProfitOrder } from '@/lib/profit';

export const dynamic = 'force-dynamic';

/** An editor may do everything here; a member with the store or finance permission only their part. */
async function canStore(s: Awaited<ReturnType<typeof sbServer>>, project: string, perm: 'store' | 'finance'): Promise<boolean> {
  if ((await s.rpc('najm_member_edits', { p_project: project })).data === true) return true;
  return (await s.rpc('najm_member_has', { p_project: project, p_perm: perm })).data === true;
}

/** GET ?project=: the products and prices the published page declares, so the owner can fill stock in one step. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('project') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner,html').eq('id', id).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== auth.user.id && !(await canStore(s, p.id, 'store'))) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  const names = new Map<string, { name: string; price: number }>();
  // keep the name as written on the page when we can find it, otherwise the normalized key
  const text = String(p.html || '');
  for (const [key, prices] of pagePrices(text)) {
    const m = text.match(new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    names.set(key, { name: m ? m[0] : key, price: Math.min(...Array.from(prices)) / 100 });
  }
  return Response.json({ products: dropTranslations(Array.from(names, ([key, v]) => ({ key: normName(key), ...v })), pageLang(text)).slice(0, 300) }, { headers: { 'cache-control': 'no-store' } });
}

/** POST {project, action: 'import'} fills the catalogue from the products the page declares (existing ones are kept).
 *  POST {project, action: 'save', id?, product} adds or changes one product. Rows are written as the signed-in
 *  owner or editor, so the table's own access rule decides. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { project?: string; action?: string; id?: string; product?: unknown } | null;
  const id = String(body?.project || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (!(await allowStrict('catalog:' + auth.user.id, 600, 120))) return Response.json({ error: 'RATE' }, { status: 429 });
  const { data: p } = await s.from('najm_projects').select('id,owner,html').eq('id', id).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  // the profit figures are for the accountant role too; product changes for the products-and-stock role (schema v107)
  if (p.owner !== auth.user.id && !(await canStore(s, p.id, body?.action === 'profit' ? 'finance' : 'store'))) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  if (body?.action === 'import') {
    const seed = dropTranslations(seedFromPage(String(p.html || '')), pageLang(String(p.html || '')));
    const { data: have, error: he } = await s.from('najm_products').select('key').eq('project_id', p.id);
    if (he) return Response.json({ error: 'NOT_READY' }, { status: 503 });
    const known = new Set((have || []).map((r) => r.key));
    const rows = seed.filter((x) => !known.has(x.key)).map((x, i) => ({ project_id: p.id, key: x.key, name: x.name, price: x.price, options: x.options, sort: known.size + i }));
    if (rows.length) { const { error } = await s.from('najm_products').insert(rows); if (error) return Response.json({ error: 'SAVE' }, { status: 500 }); }
    return Response.json({ ok: true, added: rows.length, unsure: seed.filter((x) => x.unsure && !known.has(x.key)).map((x) => x.name).slice(0, 20) });
  }
  if (body?.action === 'sheet') {
    // a CSV product sheet: new names are added, known names get the sheet's values (a hidden product stays hidden)
    const parsed = parseProductsCsv(String((body as { csv?: unknown }).csv || ''));
    if (parsed.error) return Response.json({ error: 'SHEET_' + parsed.error }, { status: 400 });
    if (parsed.products.length) {
      const now = new Date().toISOString();
      const { error } = await s.from('najm_products').upsert(parsed.products.map((x) => { const { active: _keep, cost, images, collections, ...rest } = x.product; void _keep; return { ...rest, ...(cost == null ? {} : { cost }), ...(parsed.has?.images ? { images } : {}), ...(parsed.has?.collections ? { collections } : {}), key: x.key, project_id: p.id, updated_at: now }; }), { onConflict: 'project_id,key' });
      if (error) return Response.json({ error: 'SAVE' }, { status: 500 });
    }
    return Response.json({ ok: true, saved: parsed.products.length, bad: parsed.bad.slice(0, 30), from: parsed.from || null });
  }
  if (body?.action === 'profit') {
    // profit on the paid and cash-on-delivery orders of the period, from the cost typed for each product
    const days = Math.min(365, Math.max(1, Math.floor(Number((body as { days?: unknown }).days) || 30)));
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const [o, c] = await Promise.all([
      s.from('najm_pay_orders').select('items,discount').eq('project_id', p.id).in('status', ['paid', 'cod']).gte('created_at', since).order('id', { ascending: false }).limit(2000),
      s.from('najm_products').select('key,cost').eq('project_id', p.id).not('cost', 'is', null),
    ]);
    if (o.error || c.error) return Response.json({ error: 'NOT_READY' }, { status: 503 });
    return Response.json({ ok: true, days, capped: (o.data || []).length >= 2000, profit: profitOf((o.data || []) as ProfitOrder[], c.data || []) }, { headers: { 'cache-control': 'no-store' } });
  }
  if (body?.action === 'save') {
    const c = cleanProduct(body.product);
    if (!c.ok) return Response.json({ error: c.error }, { status: 400 });
    const row = { ...c.product, key: c.key, updated_at: new Date().toISOString() };
    const pid = String(body.id || '');
    const w = /^[0-9a-f-]{36}$/i.test(pid)
      ? await s.from('najm_products').update(row).eq('project_id', p.id).eq('id', pid).select('id')
      : await s.from('najm_products').insert({ ...row, project_id: p.id }).select('id');
    if (w.error) return Response.json({ error: w.error.code === '23505' ? 'DUPLICATE' : 'SAVE' }, { status: w.error.code === '23505' ? 409 : 500 });
    if (!w.data?.length) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    return Response.json({ ok: true, id: w.data[0].id });
  }
  return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
}
