// A project's files and the owner's own GitLab repository (gitlab.com): push all of them as one commit, or pull them back.
// The token is the owner's project or personal access token with the api scope, kept in najm_connections.
import { connection } from '@/lib/connections';
import { FILE_PATH } from '@/lib/github';

type Gl = { token: string; repo: string; branch: string };
export const GL_TOKEN = /^(glpat-[A-Za-z0-9_-]{20,80}|gl[a-z]{2,6}-[A-Za-z0-9_-]{20,80})$/;
export const GL_REPO = /^[A-Za-z0-9_.-]{1,255}(\/[A-Za-z0-9_.-]{1,255}){1,5}$/;
export const GL_BRANCH = /^[A-Za-z0-9._\/-]{1,100}$/;

async function gl(c: Pick<Gl, 'token' | 'repo'>, path: string, init: RequestInit = {}) {
  const r = await fetch('https://gitlab.com/api/v4/projects/' + encodeURIComponent(c.repo) + path, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { 'private-token': c.token, 'user-agent': 'najm', ...(init.body ? { 'content-type': 'application/json' } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j: j as Record<string, unknown> | Record<string, unknown>[] };
}

export async function verifyGitlab(token: string, repo: string, branch: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!GL_TOKEN.test(token)) return { ok: false, error: 'GL_TOKEN' };
  if (!GL_REPO.test(repo) || !GL_BRANCH.test(branch) || branch.includes('..')) return { ok: false, error: 'GL_REPO' };
  try {
    const r = await gl({ token, repo }, '');
    if (r.status === 401) return { ok: false, error: 'GL_TOKEN' };
    if (!r.ok) return { ok: false, error: 'GL_REPO' };
    const j = r.j as { path_with_namespace?: string; visibility?: string; default_branch?: string; permissions?: { project_access?: { access_level?: number } | null; group_access?: { access_level?: number } | null } };
    const level = Math.max(j.permissions?.project_access?.access_level || 0, j.permissions?.group_access?.access_level || 0);
    // 30 = Developer, enough to push; project access tokens report no level here, so only a known low level is refused
    if (j.permissions && level > 0 && level < 30) return { ok: false, error: 'GL_PUSH' };
    return { ok: true, info: { repo: j.path_with_namespace || repo, branch, private: j.visibility !== 'public', default_branch: j.default_branch || 'main' } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}

export async function gitlabFor(projectId: string) { return connection<Gl>(projectId, 'gitlab'); }

/** Every path on the branch (up to 2,000), to know which files a commit creates and which it updates. */
async function tree(c: Gl): Promise<{ ok: true; items: { path: string; type: string }[] } | { ok: false; status: number }> {
  const items: { path: string; type: string }[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await gl(c, `/repository/tree?recursive=true&per_page=100&page=${page}&ref=${encodeURIComponent(c.branch)}`);
    if (!r.ok) return page === 1 ? { ok: false, status: r.status } : { ok: true, items };
    const list = (Array.isArray(r.j) ? r.j : []) as { path: string; type: string }[];
    items.push(...list);
    if (list.length < 100) break;
  }
  return { ok: true, items };
}

export async function pushGitlab(c: Gl, files: { path: string; content: string }[], message: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const t = await tree(c);
  const empty = !t.ok && t.status === 404;
  if (!t.ok && !empty) return { ok: false, error: t.status === 401 ? 'GL_TOKEN' : 'GL_READ' };
  const have = new Set(t.ok ? t.items.filter((x) => x.type === 'blob').map((x) => x.path) : []);
  const body: Record<string, unknown> = { branch: c.branch, commit_message: message, actions: files.map((f) => ({ action: have.has(f.path) ? 'update' : 'create', file_path: f.path, content: f.content })) };
  // a branch that does not exist yet starts from the repository's default branch (or as the first commit of an empty one)
  if (empty) {
    const p = await gl(c, '');
    const def = String((p.j as { default_branch?: string }).default_branch || '');
    if (def && def !== c.branch) body.start_branch = def;
  }
  const r = await gl(c, '/repository/commits', { method: 'POST', body: JSON.stringify(body) });
  if (!r.ok) return { ok: false, error: r.status === 401 ? 'GL_TOKEN' : r.status === 403 ? 'GL_PUSH' : r.status === 400 ? 'GL_CONFLICT' : 'GL_WRITE' };
  const sha = String((r.j as { id?: string }).id || '');
  return { ok: true, url: `https://gitlab.com/${c.repo}/-/commit/${sha}` };
}

/** The files Najm can hold, read from the branch (index.html becomes the home page). Up to 61 files, 400 KB each. */
export async function pullGitlab(c: Gl): Promise<{ ok: true; files: { path: string; content: string }[]; skipped: number } | { ok: false; error: string }> {
  const t = await tree(c);
  if (!t.ok) return { ok: false, error: t.status === 401 ? 'GL_TOKEN' : t.status === 404 ? 'GL_EMPTY' : 'GL_READ' };
  const blobs = t.items.filter((x) => x.type === 'blob');
  const keep = blobs.filter((x) => x.path === 'index.html' || FILE_PATH.test(x.path)).slice(0, 61);
  const files: { path: string; content: string }[] = [];
  let skipped = blobs.length - keep.length;
  for (const x of keep) {
    const r = await fetch(`https://gitlab.com/api/v4/projects/${encodeURIComponent(c.repo)}/repository/files/${encodeURIComponent(x.path)}/raw?ref=${encodeURIComponent(c.branch)}`, { headers: { 'private-token': c.token, 'user-agent': 'najm' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!r.ok) return { ok: false, error: 'GL_READ' };
    const text = await r.text();
    if (text.length > 400_000) { skipped++; continue; }
    files.push({ path: x.path, content: text });
  }
  return { ok: true, files, skipped };
}
