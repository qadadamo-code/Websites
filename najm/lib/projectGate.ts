import { sbServer } from '@/lib/supabase/server';

const bad = (error: string, status = 400) => Response.json({ error }, { status });

/** Owner, editor or admin of a project, on Pro or Business (or admin): who may edit code and files. */
export async function codeGate(projectId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { err: bad('BAD_INPUT') };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return { err: bad('AUTH', 401) };
  const [{ data: p }, { data: prof }] = await Promise.all([
    s.from('najm_projects').select('id,owner,html,published,slug').eq('id', projectId).maybeSingle(),
    s.from('najm_profiles').select('plan,plan_expires_at,is_admin').eq('id', auth.user.id).maybeSingle(),
  ]);
  if (!p || !prof) return { err: bad('NOT_FOUND', 404) };
  if (p.owner !== auth.user.id && !prof.is_admin && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return { err: bad('EDITORS_ONLY', 403) };
  const live = !prof.plan_expires_at || new Date(prof.plan_expires_at) > new Date();
  if (!prof.is_admin && !(live && ['pro', 'business'].includes(prof.plan))) return { err: bad('PLAN_REQUIRED', 402) };
  return { s, p, uid: auth.user.id };
}

