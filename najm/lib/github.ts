// A project's files and the owner's own GitHub repository: push all of them as one commit, or pull them back.
// The token is the owner's fine-grained token for that one repository, kept in najm_connections.
import { connection } from '@/lib/connections';

type Gh = { token: string; repo: string; branch: string };
export const FILE_PATH = /^[a-z0-9][a-z0-9_-]{0,60}(\/[a-z0-9][a-z0-9_-]{0,60}){0,3}\.(html|css|js|json|txt|svg|xml|md)$/;

async function gh(c: Gh, path: string, init: RequestInit = {}) {
  const r = await fetch('https://api.github.com/repos/' + c.repo + path, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { authorization: 'Bearer ' + c.token, accept: 'application/vnd.github+json', 'user-agent': 'najm', 'x-github-api-version': '2022-11-28', ...(init.body ? { 'content-type': 'application/json' } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j: j as Record<string, unknown> };
}

export async function githubFor(projectId: string) { return connection<Gh>(projectId, 'github'); }

/** One commit with every file (the home page as index.html, or under a folder when the owner chose one). */
export async function pushFiles(c: Gh, files: { path: string; content: string }[], message: string): Promise<{ ok: true; sha: string; url: string } | { ok: false; error: string }> {
  const ref = await gh(c, '/git/ref/heads/' + encodeURIComponent(c.branch).replace(/%2F/g, '/'));
  let parent: string | null = null, baseTree: string | null = null;
  if (ref.ok) {
    parent = String((ref.j.object as { sha?: string })?.sha || '');
    const cm = await gh(c, '/git/commits/' + parent);
    if (!cm.ok) return { ok: false, error: 'GH_READ' };
    baseTree = String((cm.j.tree as { sha?: string })?.sha || '');
  } else if (ref.status === 409 || ref.status === 404) {
    // an empty repository has no branch yet: the first file goes through the contents API, then the rest follows as a commit
    const first = files[0];
    const put = await gh(c, '/contents/' + first.path, { method: 'PUT', body: JSON.stringify({ message, content: Buffer.from(first.content, 'utf8').toString('base64'), branch: c.branch }) });
    if (!put.ok) return { ok: false, error: put.status === 403 || put.status === 404 ? 'GH_PUSH' : 'GH_EMPTY' };
    if (files.length === 1) return { ok: true, sha: String((put.j.commit as { sha?: string })?.sha || ''), url: `https://github.com/${c.repo}/tree/${c.branch}` };
    return pushFiles(c, files.slice(1), message);
  } else return { ok: false, error: ref.status === 401 ? 'GH_TOKEN' : 'GH_READ' };
  const tree = await gh(c, '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: baseTree, tree: files.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.content })) }) });
  if (!tree.ok) return { ok: false, error: tree.status === 403 || tree.status === 404 ? 'GH_PUSH' : 'GH_WRITE' };
  const commit = await gh(c, '/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.j.sha, parents: parent ? [parent] : [] }) });
  if (!commit.ok) return { ok: false, error: 'GH_WRITE' };
  const upd = await gh(c, '/git/refs/heads/' + c.branch, { method: 'PATCH', body: JSON.stringify({ sha: commit.j.sha, force: false }) });
  if (!upd.ok) return { ok: false, error: upd.status === 422 ? 'GH_CONFLICT' : 'GH_WRITE' };
  return { ok: true, sha: String(commit.j.sha), url: `https://github.com/${c.repo}/commit/${commit.j.sha}` };
}

/** The files Najm can hold, read from the branch (index.html becomes the home page). Up to 61 files, 400 KB each. */
export async function pullFiles(c: Gh): Promise<{ ok: true; files: { path: string; content: string }[]; skipped: number } | { ok: false; error: string }> {
  const t = await gh(c, '/git/trees/' + encodeURIComponent(c.branch) + '?recursive=1');
  if (!t.ok) return { ok: false, error: t.status === 401 ? 'GH_TOKEN' : t.status === 404 || t.status === 409 ? 'GH_EMPTY' : 'GH_READ' };
  const items = ((t.j.tree || []) as { path: string; type: string; sha: string; size?: number }[]).filter((x) => x.type === 'blob');
  const keep = items.filter((x) => (x.path === 'index.html' || FILE_PATH.test(x.path)) && (x.size ?? 0) <= 400_000).slice(0, 61);
  const files: { path: string; content: string }[] = [];
  for (const x of keep) {
    const b = await gh(c, '/git/blobs/' + x.sha);
    if (!b.ok) return { ok: false, error: 'GH_READ' };
    files.push({ path: x.path, content: Buffer.from(String(b.j.content || ''), 'base64').toString('utf8') });
  }
  return { ok: true, files, skipped: items.length - keep.length };
}
