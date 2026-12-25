// YouTube: comments under the owner's videos. YouTube has no private messages, and it never calls us, so new comments
// are read every few minutes. The owner signs in with Google once; Najm keeps only the renewal token, on the server.

const API = 'https://www.googleapis.com/youtube/v3';
export const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl';
export const youtubeReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.NAJM_CRON_SECRET);

type Json = Record<string, unknown>;
async function call(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; json: Json }> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(9000), cache: 'no-store' });
    return { ok: r.ok, status: r.status, json: (await r.json().catch(() => ({}))) as Json };
  } catch { return { ok: false, status: 0, json: {} }; }
}
const form = (o: Record<string, string>) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });

/** The code Google hands back after the owner agrees, exchanged for tokens. Without a renewal token the link would die in an hour. */
export async function googleExchange(code: string, redirect: string): Promise<{ access: string; refresh: string } | null> {
  const r = await call('https://oauth2.googleapis.com/token', form({ code, client_id: process.env.GOOGLE_CLIENT_ID || '', client_secret: process.env.GOOGLE_CLIENT_SECRET || '', redirect_uri: redirect, grant_type: 'authorization_code' }));
  const a = r.json.access_token, f = r.json.refresh_token;
  return r.ok && typeof a === 'string' && typeof f === 'string' && String(r.json.scope || '').includes(YT_SCOPE) ? { access: a, refresh: f } : null;
}
/** A fresh one-hour access token. `gone` means the owner removed Najm's access in their Google account. */
export async function googleAccess(refresh: string): Promise<{ access?: string; gone?: boolean }> {
  if (!refresh) return { gone: true };
  const r = await call('https://oauth2.googleapis.com/token', form({ refresh_token: refresh, client_id: process.env.GOOGLE_CLIENT_ID || '', client_secret: process.env.GOOGLE_CLIENT_SECRET || '', grant_type: 'refresh_token' }));
  if (r.ok && typeof r.json.access_token === 'string') return { access: r.json.access_token };
  return { gone: r.json.error === 'invalid_grant' };
}
const bearer = (access: string) => ({ authorization: 'Bearer ' + access });

export async function ytMine(access: string): Promise<{ id: string; title: string } | null> {
  const r = await call(`${API}/channels?part=snippet&mine=true`, { headers: bearer(access) });
  const it = (Array.isArray(r.json.items) ? r.json.items[0] : null) as { id?: unknown; snippet?: { title?: unknown } } | null;
  return r.ok && it && typeof it.id === 'string' && /^[A-Za-z0-9_-]{10,40}$/.test(it.id) ? { id: it.id, title: String(it.snippet?.title || '').slice(0, 80) } : null;
}
/** The newest comment threads on every video of the channel, newest first. One call costs one unit of Google's daily quota. */
export async function ytThreads(access: string, channelId: string): Promise<unknown | null> {
  const r = await call(`${API}/commentThreads?part=snippet,replies&allThreadsRelatedToChannelId=${encodeURIComponent(channelId)}&order=time&maxResults=50&textFormat=plainText`, { headers: bearer(access) });
  return r.ok ? r.json : null;
}
/** Answers under a comment thread as the channel. */
export async function ytReply(access: string, threadId: string, text: string): Promise<{ ok: boolean; extId?: string; error?: string }> {
  const r = await call(`${API}/comments?part=snippet`, { method: 'POST', headers: { ...bearer(access), 'content-type': 'application/json' }, body: JSON.stringify({ snippet: { parentId: threadId, textOriginal: text.slice(0, 2000) } }) });
  if (r.ok && typeof r.json.id === 'string') return { ok: true, extId: ('c' + r.json.id).slice(0, 300) };
  const reason = String((((r.json.error as Json)?.errors as Json[]) || [])[0]?.reason || '');
  return { ok: false, error: r.status === 0 ? 'UNREACHABLE' : r.status === 401 ? 'TOKEN_EXPIRED' : /quota|rateLimit/i.test(reason) ? 'QUOTA' : r.status === 404 || reason === 'commentNotFound' ? 'COMMENT_GONE' : r.status === 403 ? 'NO_PERMISSION' : 'SEND_FAILED' };
}
