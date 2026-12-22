// A project's files and the owner's own GitHub repository: push all of them as one commit, or pull them back.
// The token is the owner's fine-grained token for that one repository, kept in najm_connections.
import { createHash } from 'node:crypto';
import { connection } from '@/lib/connections';
import { okBranch, localAssets, inlineAssets } from '@/lib/branchPreview';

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

/** The repository's branches (up to 60), the connected one first. */
export async function listBranches(c: Gh): Promise<{ ok: true; branches: string[] } | { ok: false; error: string }> {
  const r = await fetch('https://api.github.com/repos/' + c.repo + '/branches?per_page=60', {
    cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { authorization: 'Bearer ' + c.token, accept: 'application/vnd.github+json', 'user-agent': 'najm', 'x-github-api-version': '2022-11-28' },
  });
  if (!r.ok) return { ok: false, error: r.status === 401 ? 'GH_TOKEN' : 'GH_READ' };
  const list = (await r.json().catch(() => [])) as { name?: string }[];
  const names = (Array.isArray(list) ? list : []).map((x) => String(x?.name || '')).filter(okBranch);
  return { ok: true, branches: [...names.filter((n) => n === c.branch), ...names.filter((n) => n !== c.branch)] };
}

/** The home page of any branch, with that branch's own CSS and JS inside it. Read only: nothing is saved anywhere. */
export async function peekBranch(c: Gh, branch: string): Promise<{ ok: true; html: string; missing: string[] } | { ok: false; error: string }> {
  if (!okBranch(branch)) return { ok: false, error: 'BAD_INPUT' };
  const t = await gh(c, '/git/trees/' + encodeURIComponent(branch) + '?recursive=1');
  if (!t.ok) return { ok: false, error: t.status === 401 ? 'GH_TOKEN' : t.status === 404 || t.status === 409 ? 'GH_EMPTY' : 'GH_READ' };
  const blobs = new Map(((t.j.tree || []) as { path: string; type: string; sha: string; size?: number }[]).filter((x) => x.type === 'blob' && (x.size ?? 0) <= 400_000).map((x) => [x.path, x.sha]));
  const read = async (path: string) => { const sha = blobs.get(path); if (!sha) return null; const b = await gh(c, '/git/blobs/' + sha); return b.ok ? Buffer.from(String(b.j.content || ''), 'base64').toString('utf8') : null; };
  const html = await read('index.html');
  if (html === null || !/<html[\s>]/i.test(html)) return { ok: false, error: 'GH_NOHOME' };
  const files: Record<string, string> = {}, missing: string[] = [];
  for (const p of localAssets(html)) { const body = await read(p); if (body === null) missing.push(p); else files[p] = body; }
  return { ok: true, html: inlineAssets(html, files), missing };
}

/** The latest commits on the branch, newest first, for the history list in Files. */
export async function commitHistory(c: Gh): Promise<{ ok: true; commits: { sha: string; msg: string; by: string; at: string; url: string }[] } | { ok: false; error: string }> {
  const r = await fetch('https://api.github.com/repos/' + c.repo + '/commits?per_page=15&sha=' + encodeURIComponent(c.branch), {
    cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { authorization: 'Bearer ' + c.token, accept: 'application/vnd.github+json', 'user-agent': 'najm', 'x-github-api-version': '2022-11-28' },
  });
  if (!r.ok) return { ok: false, error: r.status === 401 ? 'GH_TOKEN' : r.status === 409 || r.status === 404 ? 'GH_EMPTY' : 'GH_READ' };
  const list = (await r.json().catch(() => [])) as { sha: string; html_url: string; commit: { message: string; author?: { name?: string; date?: string } } }[];
  return { ok: true, commits: (Array.isArray(list) ? list : []).map((x) => ({ sha: x.sha.slice(0, 7), msg: String(x.commit?.message || '').split('\n')[0].slice(0, 140), by: String(x.commit?.author?.name || ''), at: String(x.commit?.author?.date || ''), url: String(x.html_url || '') })) };
}

/** Git's own id for a file's content, so Najm can tell which files differ from the branch without downloading them. */
function blobSha(content: string) {
  const buf = Buffer.from(content, 'utf8');
  return createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + buf.length + '\0', 'utf8'), buf])).digest('hex');
}

/** What a push would change on the branch: files added, changed, and Najm-type files that are on the branch but not in the project. */
export async function compareFiles(c: Gh, files: { path: string; content: string }[]): Promise<{ ok: true; added: string[]; changed: string[]; removed: string[] } | { ok: false; error: string }> {
  const t = await gh(c, '/git/trees/' + encodeURIComponent(c.branch) + '?recursive=1');
  if (!t.ok && (t.status === 404 || t.status === 409)) return { ok: true, added: files.map((f) => f.path), changed: [], removed: [] };
  if (!t.ok) return { ok: false, error: t.status === 401 ? 'GH_TOKEN' : 'GH_READ' };
  const remote = new Map(((t.j.tree || []) as { path: string; type: string; sha: string }[]).filter((x) => x.type === 'blob').map((x) => [x.path, x.sha]));
  const added: string[] = [], changed: string[] = [];
  for (const f of files) { const r = remote.get(f.path); if (!r) added.push(f.path); else if (r !== blobSha(f.content)) changed.push(f.path); }
  const mine = new Set(files.map((f) => f.path));
  const removed = [...remote.keys()].filter((p) => (p === 'index.html' || FILE_PATH.test(p)) && !mine.has(p));
  return { ok: true, added, changed, removed };
}

/** Send the files as a pull request instead of writing to the branch: a new branch from the current head, one commit, then the request.
 *  The owner reviews and merges it on GitHub, which is also where a clash with other changes gets resolved. */
export async function pushAsPull(c: Gh, files: { path: string; content: string }[], message: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ref = await gh(c, '/git/ref/heads/' + encodeURIComponent(c.branch).replace(/%2F/g, '/'));
  if (!ref.ok) return { ok: false, error: ref.status === 401 ? 'GH_TOKEN' : 'GH_EMPTY' };
  const head = String((ref.j.object as { sha?: string })?.sha || '');
  const name = 'najm/' + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const mk = await gh(c, '/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + name, sha: head }) });
  if (!mk.ok) return { ok: false, error: mk.status === 403 || mk.status === 404 ? 'GH_PUSH' : mk.status === 422 ? 'GH_BRANCH' : 'GH_WRITE' };
  const pushed = await pushFiles({ ...c, branch: name }, files, message);
  if (!pushed.ok) return pushed;
  const pr = await gh(c, '/pulls', { method: 'POST', body: JSON.stringify({ title: message.slice(0, 120), head: name, base: c.branch, body: 'Sent from Najm. Review the changes here, then merge.' }) });
  if (!pr.ok) return { ok: false, error: pr.status === 422 ? 'GH_NOCHANGE' : 'GH_WRITE' };
  return { ok: true, url: String(pr.j.html_url || '') };
}
