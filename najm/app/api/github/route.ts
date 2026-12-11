import { codeGate } from '@/lib/projectGate';
import { githubFor, pullFiles, pushFiles, FILE_PATH } from '@/lib/github';
import { gitlabFor, pullGitlab, pushGitlab } from '@/lib/gitlab';
import { bitbucketFor, pullBitbucket, pushBitbucket } from '@/lib/bitbucket';
import { allow } from '@/lib/rateLimit';
import { serverChecks } from '@/lib/sitecheck';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** POST {projectId, action: 'push' | 'pull', provider?: 'github' | 'gitlab', message?}: send the project's files to the owner's GitHub repository as one
 *  commit, or bring the repository's files into the project (the earlier copies stay in each file's history). */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; action?: string; message?: string; provider?: string };
  const lab = b.provider === 'gitlab', bkt = b.provider === 'bitbucket';
  const g = await codeGate(String(b.projectId || ''));
  if ('err' in g) return g.err;
  const { s, p, uid } = g;
  if (!(await allow('gh:' + p.id, 600, 10))) return Response.json({ error: 'RATE' }, { status: 429 });
  const c = bkt ? await bitbucketFor(p.id) : lab ? await gitlabFor(p.id) : await githubFor(p.id);
  if (!c) return Response.json({ error: bkt ? 'BB_OFF' : lab ? 'GL_OFF' : 'GH_OFF' }, { status: 404 });

  if (b.action === 'push') {
    const { data: rows, error } = await s.from('najm_files').select('path,content').eq('project_id', p.id).order('path');
    if (error) return Response.json({ error: 'OFF' }, { status: 503 });
    const files = [...(p.html ? [{ path: 'index.html', content: String(p.html) }] : []), ...((rows || []) as { path: string; content: string }[])];
    if (!files.length) return Response.json({ error: 'EMPTY' }, { status: 400 });
    const msg = String(b.message || '').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Update from Najm';
    const r = bkt ? await pushBitbucket(c, files, msg) : lab ? await pushGitlab(c, files, msg) : await pushFiles(c, files, msg);
    return r.ok ? Response.json({ ok: true, url: r.url, files: files.length }) : Response.json({ error: r.error }, { status: 409 });
  }

  if (b.action === 'pull') {
    const r = bkt ? await pullBitbucket(c) : lab ? await pullGitlab(c) : await pullFiles(c);
    if (!r.ok) return Response.json({ error: r.error }, { status: 409 });
    let pages = 0, home = false;
    const blocked: string[] = [];
    for (const f of r.files) {
      if (f.path === 'index.html') {
        if (!/<html[\s>]/i.test(f.content) || f.content === p.html) continue;
        // a live site never takes a home page with a critical problem that it did not have before
        if (p.published) {
          const before = new Set(serverChecks(p.html || '').filter((i) => i.level === 'critical').map((i) => i.id));
          if (serverChecks(f.content).some((i) => i.level === 'critical' && !before.has(i.id))) { blocked.push('index.html'); continue; }
        }
        const { error } = await s.from('najm_projects').update({ html: f.content, updated_at: new Date().toISOString() }).eq('id', p.id);
        if (!error) { home = true; await s.from('najm_versions').insert({ project_id: p.id, owner: uid, html: f.content, label: bkt ? 'من Bitbucket' : lab ? 'من GitLab' : 'من GitHub', kind: 'code' }); }
        continue;
      }
      if (!FILE_PATH.test(f.path)) continue;
      const { error } = await s.from('najm_files').upsert({ project_id: p.id, path: f.path, content: f.content }, { onConflict: 'project_id,path' });
      if (error) return Response.json({ error: /FILES_LIMIT/.test(error.message) ? 'LIMIT' : /FILES_SIZE/.test(error.message) ? 'SIZE' : 'FAILED', done: pages }, { status: 409 });
      pages++;
    }
    return Response.json({ ok: true, files: pages, home, skipped: r.skipped, blocked });
  }
  return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
}
