import { sbServer } from '@/lib/supabase/server';
import { flagOn, pausedResponse } from '@/lib/flags';
import { applyOps, cleanOps } from '@/lib/visualEdit';
import { serverChecks } from '@/lib/sitecheck';

export const dynamic = 'force-dynamic';

/**
 * POST {projectId, ops, base}: saves visual edits made in NAJM Studio. The operations are replayed on the saved page
 * with the same parser the preview used, so the result is what the owner saw. Free of stars, paid plans, owner and
 * editor members. `base` is the length of the page the editor started from; a different page means it changed meanwhile.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; ops?: unknown; base?: number };
  const ops = cleanOps(b.ops);
  if (!b.projectId || !/^[0-9a-f-]{36}$/i.test(b.projectId) || !ops.length) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (await flagOn('studio_paused')) return pausedResponse();
  const uid = auth.user.id;
  const [{ data: p }, { data: payer }] = await Promise.all([
    s.from('najm_projects').select('id,owner,html,building_since,published').eq('id', b.projectId).single(),
    s.rpc('najm_payer', { p_project: b.projectId }),
  ]);
  const profile = payer as { plan: string; plan_expires_at: string | null; is_admin: boolean } | null;
  if (!p || !p.html || !profile) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== uid && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  const paid = profile.is_admin || (!!profile.plan && profile.plan !== 'free' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date()));
  if (!paid) return Response.json({ error: 'PLAN_REQUIRED' }, { status: 402 });
  if (p.building_since && Date.now() - new Date(p.building_since).getTime() < 15 * 60_000) return Response.json({ error: 'BUSY' }, { status: 409 });
  if (typeof b.base === 'number' && b.base !== p.html.length) return Response.json({ error: 'CHANGED' }, { status: 409 });
  const html = applyOps(p.html, ops);
  if (html === p.html) return Response.json({ ok: true, html });
  if (p.published) {
    const before = new Set(serverChecks(p.html).filter((i) => i.level === 'critical').map((i) => i.id));
    const crit = serverChecks(html).filter((i) => i.level === 'critical' && !before.has(i.id));
    if (crit.length) return Response.json({ error: 'CRITICAL', items: crit.map((i) => ({ ar: i.ar, en: i.en })) }, { status: 422 });
  }
  const { error } = await s.from('najm_projects').update({ html, updated_at: new Date().toISOString() }).eq('id', p.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  try {
    const { count } = await s.from('najm_versions').select('id', { count: 'exact', head: true }).eq('project_id', p.id);
    if (!count) await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html: p.html, label: 'النسخة السابقة', kind: 'base' });
    await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html, label: `تعديل بصري (${ops.length})`, kind: 'visual' });
  } catch (e) { console.error('najm visual version', String((e as Error)?.message || e).slice(0, 200)); }
  return Response.json({ ok: true, html });
}
