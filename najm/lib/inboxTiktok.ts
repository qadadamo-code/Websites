import { createHmac, timingSafeEqual } from 'node:crypto';
import { cleanText } from '@/lib/inbox';
import type { Incoming } from '@/lib/inboxChannels';

// TikTok Business Messaging: private messages of a TikTok Business account. It works only through an app that TikTok
// approved for Business Messaging (Najm's own: TIKTOK_APP_ID and TIKTOK_APP_SECRET), the business signs in once, and
// TikTok then sends every message to one address for the whole app. Written from TikTok's public documentation;
// until the app is approved none of it could be tried against TikTok itself.

const API = 'https://business-api.tiktok.com/open_api/v1.3';
export const TIKTOK_SCOPES = 'user.info.basic,biz.creator.info,message.list.read,message.list.send,message.list.manage';
export const tiktokReady = () => !!(process.env.TIKTOK_APP_ID && process.env.TIKTOK_APP_SECRET && /^https:\/\/([\w-]+\.)*tiktok\.com\//.test(process.env.TIKTOK_AUTH_URL || '') && process.env.NAJM_CRON_SECRET);
const app = () => ({ id: process.env.TIKTOK_APP_ID || '', secret: process.env.TIKTOK_APP_SECRET || '' });

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
async function call(path: string, init: RequestInit): Promise<{ ok: boolean; code: number; data: Json }> {
  try {
    const r = await fetch(API + path, { ...init, signal: AbortSignal.timeout(9000), cache: 'no-store' });
    const j = (await r.json().catch(() => ({}))) as Json;
    // TikTok answers 200 with its own code: 0 is success
    return { ok: r.ok && j.code === 0, code: typeof j.code === 'number' ? j.code : -1, data: obj(j.data) };
  } catch { return { ok: false, code: -2, data: {} }; }
}
const post = (body: Json, token?: string) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'Access-Token': token } : {}) }, body: JSON.stringify(body) });

/** TikTok shows each approved app its own sign-in address ("account holder authorization URL") in the developer
 * portal. Najm uses that address as given (TIKTOK_AUTH_URL) and only sets where to return and the signed state. */
export function tiktokAuthUrl(redirect: string, state: string) {
  const u = new URL(process.env.TIKTOK_AUTH_URL || 'https://www.tiktok.com/v2/auth/authorize');
  if (!u.searchParams.get('client_key') && !u.searchParams.get('app_id')) u.searchParams.set('client_key', app().id);
  if (!u.searchParams.get('scope')) u.searchParams.set('scope', TIKTOK_SCOPES);
  if (!u.searchParams.get('response_type')) u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', redirect); u.searchParams.set('state', state);
  return u.toString();
}

export type TtTokens = { access: string; refresh: string; open_id: string; exp: number };
function tokens(d: Json, openId = ''): TtTokens | null {
  const a = d.access_token, f = d.refresh_token, o = d.open_id || openId;
  if (typeof a !== 'string' || typeof f !== 'string' || typeof o !== 'string' || !/^[\w.-]{5,120}$/.test(o)) return null;
  return { access: a, refresh: f, open_id: o, exp: Math.floor(Date.now() / 1000) + Math.max(600, Number(d.expires_in) || 86400) };
}
export async function tiktokExchange(code: string, redirect: string): Promise<TtTokens | null> {
  const r = await call('/tt_user/oauth2/token/', post({ client_id: app().id, client_secret: app().secret, grant_type: 'authorization_code', auth_code: code, redirect_uri: redirect }));
  return r.ok ? tokens(r.data) : null;
}
/** TikTok's access token lives a day and each renewal replaces the renewal token too, so the new pair must be saved. */
export async function tiktokRefresh(refresh: string, openId: string): Promise<TtTokens | null> {
  const r = await call('/tt_user/oauth2/refresh_token/', post({ client_id: app().id, client_secret: app().secret, grant_type: 'refresh_token', refresh_token: refresh }));
  return r.ok ? tokens(r.data, openId) : null;
}
export async function tiktokAccount(access: string, openId: string): Promise<string> {
  const r = await call(`/business/get/?business_id=${encodeURIComponent(openId)}&fields=${encodeURIComponent('["username","display_name"]')}`, { headers: { 'Access-Token': access } });
  return r.ok ? cleanText(String(r.data.username ? '@' + r.data.username : r.data.display_name || ''), 80) : '';
}
/** Tells TikTok where to send this app's messages. One address serves every connected business. */
export async function tiktokHook(callback: string): Promise<boolean> {
  return (await call('/business/webhook/update/', post({ app_id: app().id, secret: app().secret, event_type: 'DIRECT_MESSAGE', callback_url: callback }))).ok;
}
export async function tiktokSend(access: string, businessId: string, conversation: string, text: string): Promise<{ ok: boolean; extId?: string; error?: string }> {
  const r = await call('/business/message/send/', post({ business_id: businessId, recipient_type: 'CONVERSATION', recipient: conversation, message_type: 'TEXT', text: { body: text.slice(0, 6000) } }, access));
  if (r.ok) { const id = obj(r.data.message).message_id || r.data.message_id; return { ok: true, extId: typeof id === 'string' ? id.slice(0, 300) : undefined }; }
  // 40100: too many requests; other refusals are most often the 48-hour window after the customer's last message
  return { ok: false, error: r.code === -2 ? 'UNREACHABLE' : r.code === 40105 || r.code === 40102 ? 'TOKEN_EXPIRED' : r.code === 40100 ? 'RATE' : 'WINDOW_CLOSED' };
}

/** "Tiktok-Signature: t=<unix>,s=<hex>": HMAC-SHA256 of "<t>.<raw body>" with the app secret, at most five minutes old. */
export function tiktokSigOk(raw: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!secret || !header) return false;
  const t = /(?:^|,)\s*t=(\d{9,12})/.exec(header)?.[1], s = /(?:^|,)\s*s=([a-f0-9]{64})/i.exec(header)?.[1];
  if (!t || !s || Math.abs(nowSec - Number(t)) > 300) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')), got = Buffer.from(s.toLowerCase());
  return want.length === got.length && timingSafeEqual(want, got);
}

/** A customer's message from TikTok's notification. Only "im_receive_msg" counts; echoes of our own answers, read
 * marks and the content-less notices TikTok sends for Europe are ignored. `account` is the business it was sent to. */
export function tiktokMessage(payload: unknown): { account: string; msg: Incoming } | null {
  const p = obj(payload);
  if (p.event !== 'im_receive_msg') return null;
  const account = String(p.user_openid || '');
  let c: Json = {};
  try { c = obj(typeof p.content === 'string' ? JSON.parse(p.content) : p.content); } catch { return null; }
  const conv = String(c.conversation_id || ''), id = String(c.message_id || ''), type = String(c.type || c.message_type || 'text').toLowerCase();
  const fromUser = obj(c.from_user);
  if (!/^[\w.-]{5,120}$/.test(account) || !conv || conv.length > 120 || conv.startsWith('c:') || !id || id.length > 200) return null;
  if (String(fromUser.role || '') === 'business_account' || String(fromUser.id || '') === account) return null;
  const text = cleanText(obj(c.text).body) || (typeof c.text === 'string' ? cleanText(c.text) : '');
  const body = type === 'text' ? text : type === 'image' ? '[صورة]' : type === 'share_post' ? '[منشور]' : type === 'sticker' ? '[ملصق]' : text || '[رسالة]';
  if (!body) return null;
  return { account, msg: { ext: conv, name: cleanText(fromUser.display_name || fromUser.nickname || c.from, 120), body, extId: id } };
}
