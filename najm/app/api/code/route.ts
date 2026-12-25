import { sbServer } from '@/lib/supabase/server';
import { flagOn, pausedResponse } from '@/lib/flags';
import { serverChecks } from '@/lib/sitecheck';

export const dynamic = 'force-dynamic';
const MAX = 900_000;

/** POST {projectId, html}: the owner saves hand-edited page code. Pro and Business only, free of stars, saved as a version. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; html?: string };
  const html = String(b.html || '');
  if (!b.projectId || html.trim().length < 20) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  if (html.length > MAX) return Response.json({ error: 'TOO_LARGE' }, { status: 413 });
  if (!/<html[\s>]/i.test(html) || !/<\/html>/i.test(html)) return Response.json({ error: 'NOT_HTML' }, { status: 422 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (await flagOn('studio_paused')) return pausedResponse();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const uid = auth.user.id;
  const [{ data: p }, { data: prof }] = await Promise.all([
    s.from('najm_projects').select('id,owner,html,building_since,published').eq('id', b.projectId).single(),
    s.from('najm_profiles').select('plan,plan_expires_at,is_admin').eq('id', uid).single(),
  ]);
  if (!p || !prof) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== uid && !prof.is_admin) return Response.json({ error: 'OWNER_ONLY' }, { status: 403 });
  const live = !prof.plan_expires_at || new Date(prof.plan_expires_at) > new Date();
  if (!prof.is_admin && !(live && ['pro', 'business'].includes(prof.plan))) return Response.json({ error: 'PLAN_REQUIRED' }, { status: 402 });
  if (p.building_since && Date.now() - new Date(p.building_since).getTime() < 15 * 60_000) return Response.json({ error: 'BUSY' }, { status: 409 });
  if (html === p.html) return Response.json({ ok: true });
  // A live site never receives code with a critical problem; the same problem already in the old code does not block.
  if (p.published) {
    const before = new Set(serverChecks(p.html || '').filter((i) => i.level === 'critical').map((i) => i.id));
    const crit = serverChecks(html).filter((i) => i.level === 'critical' && !before.has(i.id));
    if (crit.length) return Response.json({ error: 'CRITICAL', items: crit.map((i) => ({ ar: i.ar, en: i.en, sample: i.sample })) }, { status: 422 });
  }
  const { error } = await s.from('najm_projects').update({ html, updated_at: new Date().toISOString() }).eq('id', p.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  try {
    const { count } = await s.from('najm_versions').select('id', { count: 'exact', head: true }).eq('project_id', p.id);
    if (!count && p.html) await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html: p.html, label: 'النسخة السابقة', kind: 'base' });
    await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html, label: 'تعديل الكود يدوياً', kind: 'code' });
  } catch (e) { console.error('najm code version', String((e as Error)?.message || e).slice(0, 200)); }
  return Response.json({ ok: true });
}
