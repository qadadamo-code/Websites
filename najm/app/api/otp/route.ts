import { NextResponse } from 'next/server';
import { cookies, headers } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { sbServer, sbAnon } from '@/lib/supabase/server';
import { SUPABASE_URL } from '@/lib/env';
import { waOtp } from '@/lib/wa';
import { normPhone, latinDigits, otpHash, newCode, newToken, otpConfig, tapUrl } from '@/lib/otp';

export const dynamic = 'force-dynamic';
const SECRET = () => process.env.NAJM_CRON_SECRET || '';
const COOKIE = 'najm-otp';
const TTL = 600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'cache-control': 'no-store' } });

export async function GET() {
  const c = otpConfig();
  return json({ send: c.send, tap: c.tap, login: c.login });
}

export async function POST(req: Request) {
  const cfg = otpConfig();
  if (!cfg.send && !cfg.tap) return json({ error: 'off' }, 503);
  let b: { action?: string; phone?: string; purpose?: string; send?: boolean; code?: string; lang?: string } = {};
  try { b = await req.json(); } catch { return json({ error: 'bad' }, 400); }
  const store = await cookies();
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  // An account with two-step verification counts as signed in here only after the code step,
  // so a password alone can't link a new WhatsApp number to it.
  let uid = u.user?.id || null;
  if (uid) {
    const { data: lvl } = await s.auth.mfa.getAuthenticatorAssuranceLevel();
    if (lvl?.nextLevel === 'aal2' && lvl.currentLevel !== 'aal2') uid = null;
  }
  const rpc = sbAnon();

  if (b.action === 'start') {
    const purpose = b.purpose === 'login' ? 'login' : 'verify';
    if (purpose === 'verify' && !uid) return json({ error: 'auth' }, 401);
    if (purpose === 'login' && !cfg.login) return json({ error: 'off' }, 503);
    const send = !!b.send && cfg.send;
    if (!send && !cfg.tap) return json({ error: 'off' }, 503);
    const phone = b.phone ? normPhone(b.phone) : null;
    if (send && !phone) return json({ error: 'phone' }, 400);
    const h = await headers();
    const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
    const code = send ? newCode() : null;
    const token = cfg.tap ? newToken() : null;
    const { data, error } = await rpc.rpc('najm_otp_start', { p_secret: SECRET(), p_user: purpose === 'verify' ? uid : null, p_phone: send ? phone : null, p_purpose: purpose,
      p_code_hash: code ? otpHash(code) : null, p_token: token, p_ip: ip, p_ua: h.get('user-agent') || '' });
    const r = (data || {}) as { id?: string; error?: string };
    if (error || !r.id) return json({ error: r.error || 'fail' }, r.error === 'wait' || r.error === 'rate' ? 429 : 400);
    let sent = false;
    if (send && code && phone) {
      const w = await waOtp(phone, code);
      sent = w.ok;
      if (!sent) { console.error('otp send', JSON.stringify(w.j).slice(0, 300)); if (!token) return json({ error: 'send_failed' }, 502); }
    }
    store.set(COOKIE, r.id, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/otp', maxAge: TTL });
    return json({ ok: true, sent, tap: token ? tapUrl(cfg.num, token, b.lang !== 'en') : null, ttl: TTL });
  }

  const id = store.get(COOKIE)?.value || '';
  if (!UUID.test(id)) return json({ status: 'none' });

  if (b.action === 'check') {
    const code = latinDigits(String(b.code || '')).replace(/\D/g, '');
    if (code.length !== 6) return json({ status: 'wrong' });
    const { data } = await rpc.rpc('najm_otp_check', { p_secret: SECRET(), p_id: id, p_code_hash: otpHash(code) });
    const r = (data || {}) as { ok?: boolean; error?: string; left?: number };
    if (!r.ok) return json({ status: r.error || 'wrong', left: r.left });
  } else if (b.action !== 'poll') return json({ error: 'bad' }, 400);

  const { data: fin } = await rpc.rpc('najm_otp_finish', { p_secret: SECRET(), p_id: id, p_user: uid });
  const f = (fin || {}) as { status?: string; purpose?: string; email?: string; phone?: string };
  if (f.status !== 'done') return json({ status: f.status || 'pending' });
  store.delete({ name: COOKIE, path: '/api/otp' });
  if (f.purpose === 'verify') return json({ status: 'done' });

  // sign-in: the number is verified and belongs to an account. Mint a session for it on the server.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !f.email) return json({ status: 'fail' });
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: link, error: e1 } = await admin.auth.admin.generateLink({ type: 'magiclink', email: f.email });
  const th = link?.properties?.hashed_token;
  if (e1 || !th) { console.error('otp link', e1?.message); return json({ status: 'fail' }); }
  const { error: e2 } = await s.auth.verifyOtp({ token_hash: th, type: 'magiclink' });
  if (e2) { console.error('otp session', e2.message); return json({ status: 'fail' }); }
  return json({ status: 'done' });
}
