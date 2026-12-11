import { sbServer } from '@/lib/supabase/server';
import { serverChecks } from '@/lib/sitecheck';

export const dynamic = 'force-dynamic';

// The files of a multi-file project (besides the home page, which /api/code saves): list, read, save, rename,
// remove and the earlier copies of each file. Pro and Business, like hand-editing code; owners and editors.
const PATH = /^[a-z0-9][a-z0-9_-]{0,60}(\/[a-z0-9][a-z0-9_-]{0,60}){0,3}\.(html|css|js|json|txt|svg|xml|md)$/;
const MAX = 400_000;
const bad = (error: string, status = 400, extra: Record<string, unknown> = {}) => Response.json({ error, ...extra }, { status });

async function gate(projectId: string) {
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

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const g = await gate(q.get('project') || '');
  if ('err' in g) return g.err;
  const { s, p } = g;
  const path = (q.get('path') || '').toLowerCase();
  if (!path) {
    const { data, error } = await s.from('najm_files').select('path,updated_at,content').eq('project_id', p.id).order('path');
    if (error) return bad('OFF', 503); // before schema v45
    return Response.json({ files: [{ path: 'index.html', size: (p.html || '').length, home: true }, ...(data || []).map((f) => ({ path: f.path, size: f.content.length, updated_at: f.updated_at }))], slug: p.slug, published: p.published }, { headers: { 'cache-control': 'no-store' } });
  }
  if (q.get('history')) {
    const hid = Number(q.get('hid') || 0);
    if (hid) {
      const { data } = await s.from('najm_file_history').select('content,saved_at').eq('project_id', p.id).eq('path', path).eq('id', hid).maybeSingle();
      return data ? Response.json(data) : bad('NOT_FOUND', 404);
    }
    const { data } = await s.from('najm_file_history').select('id,saved_at').eq('project_id', p.id).eq('path', path).order('id', { ascending: false }).limit(20);
    return Response.json({ history: data || [] }, { headers: { 'cache-control': 'no-store' } });
  }
  if (path === 'index.html') return Response.json({ path, content: p.html || '' }, { headers: { 'cache-control': 'no-store' } });
  const { data } = await s.from('najm_files').select('content,updated_at').eq('project_id', p.id).eq('path', path).maybeSingle();
  return data ? Response.json({ path, ...data }, { headers: { 'cache-control': 'no-store' } }) : bad('NOT_FOUND', 404);
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; action?: string; path?: string; to?: string; content?: string };
  const g = await gate(String(b.projectId || ''));
  if ('err' in g) return g.err;
  const { s, p } = g;
  const path = String(b.path || '').trim().toLowerCase();
  if (!PATH.test(path) || path === 'index.html') return bad('PATH');
  if (b.action === 'rename') {
    const to = String(b.to || '').trim().toLowerCase();
    if (!PATH.test(to) || to === 'index.html' || to.slice(to.lastIndexOf('.')) !== path.slice(path.lastIndexOf('.'))) return bad('PATH');
    const { error } = await s.from('najm_files').update({ path: to }).eq('project_id', p.id).eq('path', path);
    return error ? bad(/duplicate|unique/i.test(error.message) ? 'EXISTS' : 'FAILED', 409) : Response.json({ ok: true });
  }
  const content = String(b.content ?? '');
  if (content.length > MAX) return bad('TOO_LARGE', 413);
  const ext = path.slice(path.lastIndexOf('.') + 1);
  if (ext === 'json' && content.trim()) { try { JSON.parse(content); } catch { return bad('JSON', 422); } }
  if (ext === 'html' && content.trim()) {
    if (!/<html[\s>]/i.test(content) || !/<\/html>/i.test(content)) return bad('NOT_HTML', 422);
    // a live site never receives a page with a critical problem that the earlier copy did not have
    if (p.published) {
      const { data: old } = await s.from('najm_files').select('content').eq('project_id', p.id).eq('path', path).maybeSingle();
      const before = new Set(old?.content ? serverChecks(old.content).filter((i) => i.level === 'critical').map((i) => i.id) : []);
      const crit = serverChecks(content).filter((i) => i.level === 'critical' && !before.has(i.id));
      if (crit.length) return bad('CRITICAL', 422, { items: crit.map((i) => ({ ar: i.ar, en: i.en, sample: i.sample })) });
    }
  }
  const { error } = await s.from('najm_files').upsert({ project_id: p.id, path, content }, { onConflict: 'project_id,path' });
  if (error) return bad(/FILES_LIMIT/.test(error.message) ? 'LIMIT' : /FILES_SIZE/.test(error.message) ? 'SIZE' : 'FAILED', 409);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const q = new URL(req.url).searchParams;
  const g = await gate(q.get('project') || '');
  if ('err' in g) return g.err;
  const path = (q.get('path') || '').toLowerCase();
  if (!PATH.test(path) || path === 'index.html') return bad('PATH');
  await g.s.from('najm_files').delete().eq('project_id', g.p.id).eq('path', path);
  return Response.json({ ok: true });
}
