import { sbAnon } from '@/lib/supabase/server';
import { SITES_ORIGIN } from '@/lib/env';
import { readToken, signToken } from '@/lib/siteAccount';

export const dynamic = 'force-dynamic';
const fail = (msg: string) => new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Google</title><body style="font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#F6F4FB;color:#1A0B3D"><p>${msg}</p></body></html>`, { status: 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

/** Google returns here. The code is exchanged on the server, the account Google confirms (verified email) signs in to
 *  the site, and a one-time hand-off token takes the customer back to the site's own host. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const st = readToken<{ s: string; h: string }>('g-state', q.get('state'));
  if (!st || !/^[a-z0-9-]{1,64}$/.test(st.s)) return fail('انتهت صلاحية طلب الدخول. ارجع إلى الموقع وحاول مرة أخرى.');
  const back = `https://${st.h}/s/${st.s}/account`;
  if (q.get('error') || !q.get('code')) return Response.redirect(back, 302);
  const id = process.env.GOOGLE_CLIENT_ID || '', secret = process.env.GOOGLE_CLIENT_SECRET || '', cron = process.env.NAJM_CRON_SECRET || '';
  if (!id || !secret || !cron) return fail('الدخول بحساب Google غير متاح الآن.');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, cache: 'no-store', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ code: q.get('code')!, client_id: id, client_secret: secret, redirect_uri: SITES_ORIGIN + '/s/google.cb', grant_type: 'authorization_code' }).toString(),
  }).catch(() => null);
  const t = r && r.ok ? await r.json().catch(() => null) as { id_token?: string } | null : null;
  // the token came straight from Google over TLS in exchange for our code, so its claims can be read directly (OpenID Connect)
  let c: { iss?: string; aud?: string; sub?: string; email?: string; email_verified?: boolean; name?: string; exp?: number } | null = null;
  try { c = JSON.parse(Buffer.from(String(t?.id_token || '').split('.')[1] || '', 'base64url').toString('utf8')); } catch { c = null; }
  if (!c || c.aud !== id || !['accounts.google.com', 'https://accounts.google.com'].includes(String(c.iss)) || !c.email_verified || !c.sub || !c.email || Number(c.exp) * 1000 < Date.now()) {
    return fail('تعذّر تأكيد حساب Google. حاول مرة أخرى.');
  }
  const { data } = await sbAnon().rpc('najm_site_google_login', { p_secret: cron, p_slug: st.s, p_sub: c.sub, p_email: c.email, p_name: c.name || '' });
  const res = data as { ok?: boolean; error?: string; customer?: { id: number } } | null;
  const cu = res?.customer;
  if (!cu) return fail(res?.error === 'invite' ? 'الدخول في هذا الموقع بدعوة من صاحبه فقط. تواصل معه ليضيفك.' : res?.error === 'suspended' ? 'هذا الحساب موقوف. تواصل مع صاحب الموقع.' : 'حسابات العملاء غير مفعّلة في هذا الموقع.');
  return Response.redirect(back + '?gt=' + encodeURIComponent(signToken('g-hand', { s: st.s, i: cu.id }, 120)), 302);
}
