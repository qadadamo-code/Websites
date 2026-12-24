import { cleanText } from '@/lib/inbox';
import type { Incoming } from '@/lib/inboxChannels';

// X (Twitter): the business signs in once with Najm's X app (X_CLIENT_ID, X_CLIENT_SECRET). Every five minutes Najm
// reads the posts that mention the account and its one-to-one private messages, and answers go out as a reply under
// the post or as a private message. Two limits that are X's, not Najm's: X charges the app for what it reads and
// sends, and conversations X moved to its encrypted chat are not visible to any app.

const API = 'https://api.x.com/2';
export const X_SCOPES = 'tweet.read tweet.write users.read dm.read dm.write offline.access';
export const xReady = () => !!(process.env.X_CLIENT_ID && process.env.X_CLIENT_SECRET && process.env.NAJM_CRON_SECRET);
const ID = /^[0-9]{1,25}$/;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const newer = (a: string, b: string) => { try { return BigInt(a) > BigInt(b); } catch { return false; } };
/** An id X would give to something created at this moment: the line between "before connecting" and "after". */
export const xCursorNow = (ms = Date.now()) => ((BigInt(ms) - 1288834974657n) << 22n).toString();

export function xAuthUrl(redirect: string, state: string, challenge: string) {
  const u = new URL('https://x.com/i/oauth2/authorize');
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: process.env.X_CLIENT_ID || '', redirect_uri: redirect, scope: X_SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256' })) u.searchParams.set(k, v);
  return u.toString();
}

export type XTokens = { access: string; refresh: string; exp: number };
async function token(body: Record<string, string>): Promise<XTokens | null> {
  try {
    const basic = Buffer.from(`${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`).toString('base64');
    const r = await fetch(API + '/oauth2/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + basic }, body: new URLSearchParams(body), signal: AbortSignal.timeout(9000), cache: 'no-store' });
    const j = (await r.json().catch(() => ({}))) as Json;
    if (!r.ok || typeof j.access_token !== 'string' || typeof j.refresh_token !== 'string') return null;
    return { access: j.access_token, refresh: j.refresh_token, exp: Math.floor(Date.now() / 1000) + Math.max(300, Number(j.expires_in) || 7200) };
  } catch { return null; }
}
export const xExchange = (code: string, redirect: string, verifier: string) => token({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier });
/** The access token lives two hours and each renewal replaces the renewal token, so the new pair must be saved. */
export const xRefresh = (refresh: string) => token({ grant_type: 'refresh_token', refresh_token: refresh });

async function get(access: string, path: string): Promise<Json | null> {
  try {
    const r = await fetch(API + path, { headers: { authorization: 'Bearer ' + access }, signal: AbortSignal.timeout(9000), cache: 'no-store' });
    return r.ok ? ((await r.json().catch(() => null)) as Json | null) : null;
  } catch { return null; }
}
export async function xMe(access: string): Promise<{ id: string; name: string } | null> {
  const d = obj((await get(access, '/users/me'))?.data), id = String(d.id || '');
  return ID.test(id) ? { id, name: cleanText(d.username ? '@' + d.username : d.name, 80) } : null;
}
/** Reads every page of a listing (X gives the newest first), so a busy account loses nothing between two polls.
 * A failed page means the whole read is void: the marks stay where they were and the next poll starts again. */
async function pages(access: string, path: string, done: (data: Json[]) => boolean): Promise<Json | null> {
  const data: Json[] = [], users: Json[] = [];
  let next = '';
  for (let n = 0; n < 8; n++) {
    const j = await get(access, path + (next ? '&pagination_token=' + encodeURIComponent(next) : ''));
    if (!j) return null;
    const page = arr(j.data);
    data.push(...page); users.push(...arr(obj(j.includes).users));
    next = String(obj(j.meta).next_token || '');
    if (!next || !page.length || done(page)) return { data, includes: { users } };
  }
  console.error('inbox x: more new items than one poll reads, the oldest were left', path.split('?')[0]);
  return { data, includes: { users } };
}
export const xMentions = (access: string, me: string, since: string) =>
  pages(access, `/users/${me}/mentions?max_results=100&since_id=${since}&expansions=author_id&user.fields=name,username&tweet.fields=author_id`, () => false);
/** Private messages have no "since" filter, so reading stops at the first page that reaches what was already taken. */
export const xDms = (access: string, since: string) =>
  pages(access, '/dm_events?event_types=MessageCreate&max_results=100&dm_event.fields=id,text,sender_id,dm_conversation_id&expansions=sender_id&user.fields=name,username',
    page => page.some(e => !newer(String(e.id || ''), since)));

const names = (payload: unknown) => new Map(arr(obj(obj(payload).includes).users).map(u => [String(u.id), cleanText(u.name || u.username, 120)]));
export type Found = { items: Incoming[]; cursor: string };
/** Posts that mention the account, oldest first. Each is its own thread, keyed "c:<post id>", answered by a reply. */
export function xMentionList(me: string, payload: unknown, since: string): Found {
  const who = names(payload), items: Incoming[] = []; let cursor = since;
  for (const p of arr(obj(payload).data)) {
    const id = String(p.id || ''), author = String(p.author_id || ''), body = cleanText(p.text);
    if (!ID.test(id) || !newer(id, since)) continue;
    if (newer(id, cursor)) cursor = id;
    if (!ID.test(author) || author === me || !body) continue;
    items.push({ ext: 'c:x' + id, name: who.get(author) || '', body, extId: 'xp' + id });
  }
  return { items: items.sort((a, b) => (newer(a.extId.slice(2), b.extId.slice(2)) ? 1 : -1)), cursor };
}
/** One-to-one private messages from customers, oldest first, keyed by the customer's id. Group chats are left out. */
export function xDmList(me: string, payload: unknown, since: string): Found {
  const who = names(payload), items: Incoming[] = []; let cursor = since;
  for (const e of arr(obj(payload).data)) {
    const id = String(e.id || ''), sender = String(e.sender_id || ''), conv = String(e.dm_conversation_id || ''), body = cleanText(e.text);
    if (!ID.test(id) || !newer(id, since)) continue;
    if (newer(id, cursor)) cursor = id;
    if (!ID.test(sender) || sender === me || !body || !/^\d+-\d+$/.test(conv) || !conv.split('-').includes(me)) continue;
    items.push({ ext: sender, name: who.get(sender) || '', body, extId: 'xd' + id });
  }
  return { items: items.sort((a, b) => (newer(a.extId.slice(2), b.extId.slice(2)) ? 1 : -1)), cursor };
}

/** Passes one listing's items on, oldest first, and says where its mark may move to. The mark follows only what was
 * really written: when room or time runs out, or the database refuses one, it stops at the last written item, so the
 * rest is read again next time. Only a listing taken whole moves the mark to its end. */
export async function xDrain(found: Found, since: string, room: number, take: (m: Incoming) => Promise<boolean>, timeUp: () => boolean = () => false): Promise<{ mark: string; taken: number }> {
  let mark = since, taken = 0;
  for (const m of found.items) {
    if (taken >= room || timeUp() || !(await take(m).catch(() => false))) return { mark, taken };
    mark = m.extId.slice(2); taken++;
  }
  return { mark: found.cursor, taken };
}

type Sent = { ok: boolean; extId?: string; error?: string };
async function post(access: string, path: string, body: Json, idOf: (d: Json) => unknown): Promise<Sent> {
  try {
    const r = await fetch(API + path, { method: 'POST', headers: { authorization: 'Bearer ' + access, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000), cache: 'no-store' });
    const j = (await r.json().catch(() => ({}))) as Json;
    if (r.ok) { const id = idOf(obj(j.data)); return { ok: true, extId: typeof id === 'string' ? id.slice(0, 300) : undefined }; }
    return { ok: false, error: r.status === 401 ? 'TOKEN_EXPIRED' : r.status === 403 ? 'NO_PERMISSION' : r.status === 429 ? 'RATE' : r.status === 404 ? 'COMMENT_GONE' : 'SEND_FAILED' };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}
/** A public reply under the customer's post. A post holds 280 characters. */
export const xReply = (access: string, postId: string, text: string) =>
  post(access, '/tweets', { text: text.length > 280 ? text.slice(0, 279) + '…' : text, reply: { in_reply_to_tweet_id: postId } }, d => d.id);
export const xSendDm = (access: string, customer: string, text: string) =>
  post(access, `/dm_conversations/with/${customer}/messages`, { text: text.slice(0, 9000) }, d => d.dm_event_id);
export const xUserId = (v: string) => ID.test(v);
