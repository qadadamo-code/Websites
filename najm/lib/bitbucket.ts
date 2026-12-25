// A project's files and the owner's own Bitbucket Cloud repository: push all of them as one commit, or pull them back.
// The token is the owner's repository access token (Bearer) with Repositories: Read and Write, kept in najm_connections.
import { connection } from '@/lib/connections';
import { FILE_PATH } from '@/lib/github';

type Bb = { token: string; repo: string; branch: string };
export const BB_TOKEN = /^[A-Za-z0-9_=+\/.-]{40,400}$/;
export const BB_REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
export const BB_BRANCH = /^[A-Za-z0-9._\/-]{1,100}$/;
const API = 'https://api.bitbucket.org/2.0/repositories/';
const head = (c: Pick<Bb, 'token'>) => ({ authorization: 'Bearer ' + c.token, accept: 'application/json', 'user-agent': 'najm' });
const repoPath = (repo: string) => repo.split('/').map(encodeURIComponent).join('/');

export async function verifyBitbucket(token: string, repo: string, branch: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!BB_TOKEN.test(token)) return { ok: false, error: 'BB_TOKEN' };
  if (!BB_REPO.test(repo) || !BB_BRANCH.test(branch) || branch.includes('..')) return { ok: false, error: 'BB_REPO' };
  try {
    const r = await fetch(API + repoPath(repo), { headers: head({ token }), cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (r.status === 401) return { ok: false, error: 'BB_TOKEN' };
    if (!r.ok) return { ok: false, error: 'BB_REPO' };
    const j = await r.json() as { full_name?: string; is_private?: boolean; mainbranch?: { name?: string } };
    return { ok: true, info: { repo: j.full_name || repo, branch, private: !!j.is_private, default_branch: j.mainbranch?.name || 'main' } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}

export async function bitbucketFor(projectId: string) { return connection<Bb>(projectId, 'bitbucket'); }

/** One commit with every file, through the src endpoint (form fields named by path). */
export async function pushBitbucket(c: Bb, files: { path: string; content: string }[], message: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const f = new FormData();
  f.set('message', message);
  f.set('branch', c.branch);
  for (const x of files) f.set(x.path, new Blob([x.content], { type: 'text/plain' }), x.path.split('/').pop() || x.path);
  try {
    const r = await fetch(API + repoPath(c.repo) + '/src', { method: 'POST', headers: head(c), body: f, cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!r.ok) return { ok: false, error: r.status === 401 ? 'BB_TOKEN' : r.status === 403 ? 'BB_PUSH' : 'BB_WRITE' };
    const loc = r.headers.get('location') || '';
    const sha = (loc.match(/\/commit\/([0-9a-f]{7,40})/) || [])[1] || '';
    return { ok: true, url: `https://bitbucket.org/${c.repo}/commits/${sha}` };
  } catch { return { ok: false, error: 'BB_WRITE' }; }
}

/** The files Najm can hold, read from the branch (index.html becomes the home page). Up to 61 files, 400 KB each. */
export async function pullBitbucket(c: Bb): Promise<{ ok: true; files: { path: string; content: string }[]; skipped: number } | { ok: false; error: string }> {
  const items: { path: string; size: number }[] = [];
  let url: string | null = `${API}${repoPath(c.repo)}/src/${encodeURIComponent(c.branch)}/?max_depth=5&pagelen=100`;
  try {
    for (let page = 0; url && page < 20; page++) {
      const r: Response = await fetch(url, { headers: head(c), cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!r.ok) return { ok: false, error: r.status === 401 ? 'BB_TOKEN' : r.status === 404 ? 'BB_EMPTY' : 'BB_READ' };
      const j = await r.json() as { values?: { type: string; path: string; size?: number }[]; next?: string };
      for (const v of j.values || []) if (v.type === 'commit_file') items.push({ path: v.path, size: v.size || 0 });
      url = j.next && j.next.startsWith(API) ? j.next : null;
    }
    const keep = items.filter((x) => (x.path === 'index.html' || FILE_PATH.test(x.path)) && x.size <= 400_000).slice(0, 61);
    const files: { path: string; content: string }[] = [];
    for (const x of keep) {
      const r = await fetch(`${API}${repoPath(c.repo)}/src/${encodeURIComponent(c.branch)}/${x.path.split('/').map(encodeURIComponent).join('/')}`, { headers: head(c), cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!r.ok) return { ok: false, error: 'BB_READ' };
      files.push({ path: x.path, content: await r.text() });
    }
    return { ok: true, files, skipped: items.length - keep.length };
  } catch { return { ok: false, error: 'BB_READ' }; }
}
