// Sessions of site customer accounts, checked against the database: a sign-out on every device or a suspension
// ends a cookie at once, and sign-ins and security changes are kept in the account's activity log.
import { createHmac } from 'crypto';
import { sbAnon } from '@/lib/supabase/server';
import { ACCT_COOKIE, ACCT_DAYS, cookieFrom, readSession } from '@/lib/siteAccount';

const SECRET = () => process.env.NAJM_CRON_SECRET || '';

/** When the session cookie was issued: its expiry minus the session length. */
export function sessionIssued(value: string | null | undefined): Date | null {
  const exp = Number(String(value || '').split('.')[3]);
  return Number.isFinite(exp) ? new Date((exp - ACCT_DAYS * 86400) * 1000) : null;
}

/** The signed-in customer of this site, only while the cookie is valid, the account is not suspended and no
 *  sign-out on every device happened after the cookie was issued. */
export async function sessionCustomer(req: Request, slug: string): Promise<number | null> {
  const raw = cookieFrom(req, ACCT_COOKIE);
  const id = readSession(slug, raw);
  if (!id) return null;
  const issued = sessionIssued(raw);
  if (!issued) return null;
  const { data, error } = await sbAnon().rpc('najm_site_session_ok', { p_secret: SECRET(), p_slug: slug, p_id: id, p_issued: issued.toISOString() });
  if (error) return id; // the check is not ready yet (before the database update): fall back to the cookie alone
  return data === true ? id : null;
}

/** A short device name from the browser, such as "iPhone · Safari" or "Windows · Chrome". */
export function deviceName(req: Request): string {
  const ua = req.headers.get('user-agent') || '';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, br].filter(Boolean).join(' · ') || 'جهاز غير معروف';
}

export type AccountEvent = 'signin_code' | 'signin_password' | 'signin_google' | 'signout' | 'signout_all' | 'password_set' | 'two_step_on' | 'two_step_off';

/** Records one event in the customer's activity log. Never blocks the request it belongs to. */
export async function logAccount(req: Request, slug: string, id: number, kind: AccountEvent) {
  try {
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
    const ipTag = ip ? createHmac('sha256', SECRET()).update('acct-ip:' + ip).digest('hex').slice(0, 12) : '';
    await sbAnon().rpc('najm_site_account_log', { p_secret: SECRET(), p_slug: slug, p_id: id, p_kind: kind, p_device: deviceName(req), p_ip: ipTag });
  } catch { /* the log is a record, not a gate */ }
}
