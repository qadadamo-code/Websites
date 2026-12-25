import { sbServer } from '@/lib/supabase/server';
import { flagOn, pausedResponse } from '@/lib/flags';
import { replaceText } from '@/lib/textEdit';

export const dynamic = 'force-dynamic';

/** POST {projectId, old, text, idx, total}: changes one visible text in the saved site, free, paid plans only. Saved as a version. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; old?: string; text?: string; idx?: number; total?: number };
  const old = String(b.old || '').slice(0, 6000); const text = String(b.text || '').slice(0, 6000);
  if (!b.projectId || !old.trim() || !text.trim()) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (await flagOn('studio_paused')) return pausedResponse();
  const uid = auth.user.id;
  // owner or invited member; the plan that counts is the project owner's
  const [{ data: p }, { data: payer }] = await Promise.all([
    s.from('najm_projects').select('id,html,building_since').eq('id', b.projectId).single(),
    s.rpc('najm_payer', { p_project: b.projectId }),
  ]);
  const profile = payer as { plan: string; plan_expires_at: string | null; is_admin: boolean } | null;
  if (!p || !p.html || !profile) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const paid = !!profile && (profile.is_admin || (profile.plan && profile.plan !== 'free' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date())));
  if (!paid) return Response.json({ error: 'PLAN_REQUIRED' }, { status: 402 });
  if (p.building_since && Date.now() - new Date(p.building_since).getTime() < 15 * 60_000) return Response.json({ error: 'BUSY' }, { status: 409 });
  const r = replaceText(p.html, old, text, Number(b.idx ?? 0), Number(b.total ?? 1));
  if (!r.html) return Response.json({ error: r.error || 'NOT_FOUND' }, { status: 422 });
  if (r.html === p.html) return Response.json({ ok: true, html: p.html });
  const { error } = await s.from('najm_projects').update({ html: r.html, updated_at: new Date().toISOString() }).eq('id', p.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  try {
    // Several quick text edits share one history entry, so they do not push real builds out of the 60 kept versions.
    const { data: lastV } = await s.from('najm_versions').select('id,kind,created_at').eq('project_id', p.id).order('created_at', { ascending: false }).limit(1);
    const v = lastV?.[0];
    if (!v) await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html: p.html, label: 'النسخة السابقة', kind: 'base' });
    const { error: insErr } = await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html: r.html, label: 'تعديل نص يدوي', kind: 'manual' });
    if (!insErr && v && v.kind === 'manual' && Date.now() - new Date(v.created_at).getTime() < 20 * 60_000) await s.from('najm_versions').delete().eq('id', v.id);
  } catch (e) { console.error('najm textedit version', String((e as Error)?.message || e).slice(0, 200)); }
  return Response.json({ ok: true, html: r.html });
}
