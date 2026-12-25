// Customer accounts for published sites: one-time codes and a signed, httpOnly session cookie per site.
// These accounts belong to one site each and are not Najm platform accounts (no Supabase Auth user).
import { createHmac, timingSafeEqual } from 'crypto';
import { waReady } from './wa';
import { mailReady } from './mail';

const secret = () => process.env.NAJM_CRON_SECRET || '';
export const ACCT_COOKIE = 'najm_acct';
export const ACCT_DAYS = 30;
export const SLUG_RE = /^[a-z0-9-]{1,64}$/;

/** Which ways of receiving a code work right now (WhatsApp needs WA_TOKEN, WA_PHONE_ID and WA_OTP_TEMPLATE; email needs SMTP). */
export function acctChannels() {
  const base = !!secret();
  return { wa: base && waReady() && !!process.env.WA_OTP_TEMPLATE, email: base && mailReady(), google: base && googleReady() };
}

/** Google sign-in for site customers needs the Google keys and GOOGLE_SIGNIN_LIVE=1. The flag is separate because the
 * same keys also serve the inbox's YouTube connection, and while Google still holds the app in "testing" only listed
 * test users can sign in: a customer of a published site would meet a refusal page. Set the flag once it is published. */
export const googleReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_SIGNIN_LIVE === '1');

const mac = (s: string) => createHmac('sha256', secret()).update('site-acct:' + s).digest('base64url');

export function signSession(slug: string, id: number, days = ACCT_DAYS) {
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  const body = `v1.${slug}.${id}.${exp}`;
  return body + '.' + mac(body);
}

/** The customer id in a valid cookie for this site, or null. */
export function readSession(slug: string, value: string | undefined | null): number | null {
  if (!value || !secret()) return null;
  const parts = value.split('.');
  if (parts.length !== 5 || parts[0] !== 'v1' || parts[1] !== slug) return null;
  const id = Number(parts[2]), exp = Number(parts[3]);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
  const want = Buffer.from(mac(parts.slice(0, 4).join('.')));
  const got = Buffer.from(parts[4]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return id;
}

export const siteCodeHash = (slug: string, code: string) => createHmac('sha256', secret()).update(`site-otp:${slug}:${code}`).digest('hex');

export function cleanEmail(raw: unknown): string | null {
  const e = String(raw || '').trim().toLowerCase();
  return e.length <= 200 && /^[^\s@<>"']{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/.test(e) ? e : null;
}

export const cookieOpts = (slug: string, maxAge: number) => ({
  httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/s/' + slug, maxAge,
});

/** Read one cookie from a request header (route handlers on the sites origin). */
export function cookieFrom(req: Request, name: string) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) { try { return decodeURIComponent(part.slice(i + 1)); } catch { return part.slice(i + 1); } }
  }
  return null;
}

export const maskTarget = (t: string) => t.includes('@')
  ? t.replace(/^(.{1,2})[^@]*(@.*)$/, '$1•••$2')
  : '+' + t.slice(0, 3) + ' ••• ' + t.slice(-3);

/** Short signed tokens: the Google sign-in state (site, where to return) and the hand-off back to the site's own host. */
export function signToken(kind: string, body: Record<string, string | number>, ttlSec: number) {
  const payload = Buffer.from(JSON.stringify({ ...body, k: kind, x: Math.floor(Date.now() / 1000) + ttlSec })).toString('base64url');
  return payload + '.' + mac('tok:' + payload);
}
export function readToken<T extends Record<string, unknown>>(kind: string, token: string | null | undefined): T | null {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig || !secret()) return null;
  const want = Buffer.from(mac('tok:' + payload)), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as T & { k?: string; x?: number };
    return o.k === kind && typeof o.x === 'number' && o.x > Date.now() / 1000 ? o : null;
  } catch { return null; }
}
