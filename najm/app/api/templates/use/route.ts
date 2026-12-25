import { sbServer, sbAnon } from '@/lib/supabase/server';
import { TEMPLATES } from '@/lib/templates';
import { tplBuilt, tplSlug } from '@/lib/tplBuilt';
import { siteLimit } from '@/lib/plans';

export const dynamic = 'force-dynamic';

/** Start a project from a ready template: the owner gets the complete built site at once, with nothing to wait for
 *  and no stars spent, then makes it theirs. Paid plans only (a free account keeps its first-design flow). */
export async function POST(req: Request) {
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const tpl = TEMPLATES.find((x) => x.id === id);
  if (!tpl || !tplBuilt(tpl.id)) return Response.json({ error: 'NO_TEMPLATE' }, { status: 404 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const uid = auth.user.id;
  const { data: pf } = await s.from('najm_profiles').select('plan,plan_expires_at,is_admin').eq('id', uid).single();
  const paid = !!pf && (pf.is_admin || (pf.plan && pf.plan !== 'free' && (!pf.plan_expires_at || new Date(pf.plan_expires_at) > new Date())));
  if (!paid) return Response.json({ error: 'PLAN_REQUIRED' }, { status: 402 });
  const lim = siteLimit(pf?.plan, pf?.is_admin);
  if (lim !== null) {
    const { count } = await s.from('najm_projects').select('id', { count: 'exact', head: true }).eq('owner', uid).not('html', 'is', null).is('archived_at', null);
    if ((count ?? 0) >= lim) return Response.json({ error: 'SITE_LIMIT', limit: lim }, { status: 402 });
  }
  const { data } = await sbAnon().rpc('najm_public_site', { p_slug: tplSlug(tpl.id) });
  const row = Array.isArray(data) ? data[0] : data;
  const html = typeof row?.html === 'string' ? row.html : '';
  if (html.length < 3000 || !/<!DOCTYPE html>/i.test(html)) return Response.json({ error: 'NO_TEMPLATE' }, { status: 404 });
  const { data: made, error } = await s.from('najm_projects').insert({ owner: uid, name: tpl.ar, prompt: tpl.prompt, kind: tpl.kind, html }).select('id').single();
  if (error || !made) return Response.json({ error: 'SAVE' }, { status: 500 });
  await s.from('najm_versions').insert({ project_id: made.id, owner: uid, html, label: 'قالب: ' + tpl.ar, kind: 'build' });
  return Response.json({ id: made.id });
}
