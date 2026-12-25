import { NextResponse } from 'next/server';
import { sbAnon } from '@/lib/supabase/server';
import { waOtp } from '@/lib/wa';
import { sendMail } from '@/lib/mail';
import { normPhone, latinDigits, newCode } from '@/lib/otp';
import { connectionBySlug, ownerMailerBySlug, sendSms } from '@/lib/connections';
import { ACCT_COOKIE, ACCT_DAYS, SLUG_RE, acctChannels, signSession, siteCodeHash, cleanEmail, cookieOpts, maskTarget } from '@/lib/siteAccount';
import { sessionCustomer, logAccount } from '@/lib/siteSession';

// Customer accounts of one published site (sites origin). The session cookie is scoped to /s/{slug}.
export const dynamic = 'force-dynamic';
const SECRET = () => process.env.NAJM_CRON_SECRET || '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
type Customer = { id: number; phone: string | null; email: string | null; name: string | null };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

// Every published site shares the sites origin, so a cookie limited to /s/{slug} is still sent when another site's
// script calls this route. Until each site has its own origin, calls on the shared host must come from a page of
// this same site. (This stops ordinary cross-site reads; a separate origin per site is the full fix.)
const SITES_HOST = (process.env.NEXT_PUBLIC_SITES_HOST || 'najm-six.vercel.app').toLowerCase();
function fromThisSite(req: Request, slug: string) {
  const host = (req.headers.get('host') || '').toLowerCase().replace(/:\d+$/, '');
  if (host !== SITES_HOST) return true; // a customer's own domain is its own origin
  try {
    const r = new URL(req.headers.get('referer') || '');
    return r.host.toLowerCase() === SITES_HOST && (r.pathname === '/s/' + slug || r.pathname.startsWith('/s/' + slug + '/'));
  } catch { return false; }
}

async function slugOf(params: Promise<{ slug: string }>) {
  const slug = (await params).slug.toLowerCase();
  return SLUG_RE.test(slug) ? slug : null;
}

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = await slugOf(params);
  if (!slug) return json({ error: 'bad' }, 400);
  if (!fromThisSite(req, slug)) return json({ error: 'origin' }, 403);
  const a = new URL(req.url).searchParams.get('a') || 'me';
  const rpc = sbAnon();
  const id = await sessionCustomer(req, slug);
  if (a === 'activity') {
    if (!id) return json({ error: 'auth' }, 401);
    const { data } = await rpc.rpc('najm_site_my_events', { p_secret: SECRET(), p_slug: slug, p_id: id });
    return json({ events: data || [] });
  }
  if (a === 'orders') {
    if (!id) return json({ error: 'auth' }, 401);
    const { data } = await rpc.rpc('najm_site_customer_orders', { p_secret: SECRET(), p_slug: slug, p_id: id });
    if (!data) return json({ error: 'auth' }, 401);
    return json(data);
  }
  const [{ data: on }, me] = await Promise.all([
    rpc.rpc('najm_site_accounts_enabled', { p_slug: slug }),
    id ? rpc.rpc('najm_site_customer_get', { p_secret: SECRET(), p_slug: slug, p_id: id }) : Promise.resolve({ data: null }),
  ]);
  const ch = await channelsFor(slug);
  const sec = id && me.data ? ((await rpc.rpc('najm_site_customer_security', { p_secret: SECRET(), p_slug: slug, p_id: id })).data as { password?: boolean; two_step?: boolean; google?: boolean } | null) : null;
  const hasPw = sec ? sec.password === true : id && me.data ? (await rpc.rpc('najm_site_customer_has_password', { p_secret: SECRET(), p_slug: slug, p_id: id })).data === true : false;
  return json({ enabled: on === true, channels: on === true ? ch : { wa: false, email: false, google: false }, password: on === true, customer: me.data ? { ...(me.data as Customer), has_password: hasPw, two_step: sec?.two_step === true, google: sec?.google === true } : null });
}

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = await slugOf(params);
  if (!slug) return json({ error: 'bad' }, 400);
  // JSON only: a cross-site form cannot send it without a preflight that this route never allows.
  if (!/^application\/json/i.test(req.headers.get('content-type') || '')) return json({ error: 'bad' }, 415);
  if (!fromThisSite(req, slug)) return json({ error: 'origin' }, 403);
  let b: { action?: string; channel?: string; target?: string; ticket?: string; code?: string; name?: string; login?: string; password?: string } = {};
  try { b = await req.json(); } catch { return json({ error: 'bad' }, 400); }
  const rpc = sbAnon();

  if (b.action === 'start') {
    const ch = await channelsFor(slug);
    const channel = b.channel === 'email' ? 'email' : 'wa';
    if (!ch[channel]) return json({ error: 'channel' }, 503);
    const target = channel === 'wa' ? normPhone(String(b.target || '')) : cleanEmail(b.target);
    if (!target) return json({ error: channel === 'wa' ? 'phone' : 'email' }, 400);
    return sendCode(req, slug, channel, target);
  }

  if (b.action === 'verify') {
    const ticket = String(b.ticket || '');
    const code = latinDigits(String(b.code || '')).replace(/\D/g, '');
    if (!UUID.test(ticket) || code.length !== 6) return json({ error: 'wrong' }, 400);
    const { data } = await rpc.rpc('najm_site_otp_verify', { p_secret: SECRET(), p_slug: slug, p_id: ticket, p_code_hash: siteCodeHash(slug, code) });
    const r = (data || {}) as { ok?: boolean; error?: string; left?: number; new?: boolean; customer?: Customer };
    if (!r.ok || !r.customer) return json({ error: r.error || 'wrong', left: r.left }, 400);
    const res = json({ ok: true, new: !!r.new, customer: r.customer });
    res.cookies.set(ACCT_COOKIE, signSession(slug, r.customer.id), cookieOpts(slug, ACCT_DAYS * 86400));
    await logAccount(req, slug, r.customer.id, 'signin_code');
    if (r.new) {
      // a new customer account starts the owner's "new customer" automations (after the response)
      const c = r.customer;
      const { fireFlows } = await import('@/lib/flows');
      const { later } = await import('@/lib/events');
      later(async () => { await fireFlows({ slug }, 'signup', { name: c.name, email: c.email, phone: c.phone, via: 'code' }, { key: 'signup:' + slug + ':' + c.id }); });
    }
    return res;
  }

  // Password sign-in for customers who verified once with a code and then set a password.
  if (b.action === 'password_login') {
    const login = String(b.login || '').trim().slice(0, 200); const password = String(b.password || '').slice(0, 200);
    if (!login || !password) return json({ error: 'wrong' }, 400);
    const { data } = await rpc.rpc('najm_site_password_login', { p_secret: SECRET(), p_slug: slug, p_login: login, p_password: password });
    const r = (data || {}) as { ok?: boolean; error?: string; customer?: Customer; two_step?: boolean; phone?: string | null; email?: string | null };
    // the customer asked for a second step: the password was right, now a code goes to their phone or email
    if (r.two_step) {
      const ch = await channelsFor(slug);
      if (r.phone && ch.wa) return sendCode(req, slug, 'wa', r.phone, { two_step: true });
      if (r.email && ch.email) return sendCode(req, slug, 'email', r.email, { two_step: true });
      return json({ error: 'channel' }, 503);
    }
    if (!r.ok || !r.customer) return json({ error: r.error || 'wrong' }, r.error === 'locked' ? 429 : 400);
    const res = json({ ok: true, customer: r.customer });
    res.cookies.set(ACCT_COOKIE, signSession(slug, r.customer.id), cookieOpts(slug, ACCT_DAYS * 86400));
    await logAccount(req, slug, r.customer.id, 'signin_password');
    return res;
  }
  if (b.action === 'set_password') {
    const id = await sessionCustomer(req, slug);
    if (!id) return json({ error: 'auth' }, 401);
    const password = String(b.password || '');
    if (password.length < 8 || password.length > 200 || !/[A-Za-z\u0600-\u06FF]/.test(password) || !/\d/.test(password)) return json({ error: 'weak' }, 400);
    const { data } = await rpc.rpc('najm_site_customer_set_password', { p_secret: SECRET(), p_slug: slug, p_id: id, p_password: password });
    if (data === true) await logAccount(req, slug, id, 'password_set');
    return json({ ok: data === true });
  }

  if (b.action === 'two_step') {
    const id = await sessionCustomer(req, slug);
    if (!id) return json({ error: 'auth' }, 401);
    const on = (b as { on?: boolean }).on === true;
    if (on) { const ch = await channelsFor(slug); if (!ch.wa && !ch.email) return json({ error: 'channel' }, 503); }
    const { data } = await rpc.rpc('najm_site_customer_two_step', { p_secret: SECRET(), p_slug: slug, p_id: id, p_on: on });
    if (data === true) await logAccount(req, slug, id, on ? 'two_step_on' : 'two_step_off');
    return data === true ? json({ ok: true, on }) : json({ error: on ? 'password_first' : 'fail' }, 400);
  }

  if (b.action === 'signout') {
    const me = await sessionCustomer(req, slug);
    if (me) await logAccount(req, slug, me, 'signout');
    const res = json({ ok: true });
    res.cookies.set(ACCT_COOKIE, '', cookieOpts(slug, 0));
    return res;
  }

  // Ends every session of this account, on every device, this one included.
  if (b.action === 'signout_all') {
    const me = await sessionCustomer(req, slug);
    if (!me) return json({ error: 'auth' }, 401);
    await logAccount(req, slug, me, 'signout_all');
    const { data } = await rpc.rpc('najm_site_signout_all', { p_secret: SECRET(), p_slug: slug, p_id: me });
    const res = json({ ok: data === true });
    res.cookies.set(ACCT_COOKIE, '', cookieOpts(slug, 0));
    return res;
  }

  if (b.action === 'name') {
    const id = await sessionCustomer(req, slug);
    if (!id) return json({ error: 'auth' }, 401);
    const name = String(b.name || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const { data } = await rpc.rpc('najm_site_customer_name', { p_secret: SECRET(), p_slug: slug, p_id: id, p_name: name });
    return json({ ok: data === true, name });
  }

  return json({ error: 'bad' }, 400);
}

/** Ways to receive a code for this site: Najm's own WhatsApp and mailbox, or the owner's own Twilio (SMS) and Resend (email). */
async function channelsFor(slug: string) {
  const ch = acctChannels();
  if (ch.wa && ch.email) return ch;
  const [tw, rs] = await Promise.all([ch.wa ? null : connectionBySlug(slug, 'twilio'), ch.email ? null : ownerMailerBySlug(slug)]);
  return { ...ch, wa: ch.wa || !!tw, email: ch.email || !!rs };
}

/** Sends a one-time code to a phone (WhatsApp) or email and returns its ticket. */
async function sendCode(req: Request, slug: string, channel: 'wa' | 'email', target: string, extra: Record<string, unknown> = {}) {
  const rpc = sbAnon();
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const code = newCode();
  const { data, error } = await rpc.rpc('najm_site_otp_start', { p_secret: SECRET(), p_slug: slug, p_channel: channel, p_target: target, p_code_hash: siteCodeHash(slug, code), p_ip: ip });
  const r = (data || {}) as { id?: string; name?: string; error?: string };
  if (error || !r.id) return json({ error: r.error || 'fail' }, r.error === 'wait' || r.error === 'rate' ? 429 : r.error === 'off' ? 404 : 400);
  let sent = false;
  if (channel === 'wa') {
    const w = await waOtp(target, code);
    sent = w.ok;
    if (!sent) console.error('site otp wa', JSON.stringify(w.j).slice(0, 300));
    // the owner's own Twilio account sends the code by SMS when WhatsApp is not available
    if (!sent) {
      const tw = await connectionBySlug<{ sid: string; token: string; from: string }>(slug, 'twilio');
      const intl = '+' + target.replace(/\D/g, '').replace(/^00/, '');
      if (tw) sent = await sendSms(tw.sid, tw.token, tw.from, intl, `${(r.name || '').slice(0, 40)} code: ${code}`.trim());
    }
  } else {
    const site = (r.name || '').slice(0, 80);
    const own = await ownerMailerBySlug(slug); // the owner's own Resend, SendGrid or Mailgun, otherwise Najm's mailbox
    const sendVia = own ? async (to: string, subject: string, html: string, text: string) => ({ ok: await own(to, subject, html, text, site) }) : sendMail;
    const m = await sendVia(target, `رمز الدخول ${code}${site ? ' · ' + site : ''}`,
      `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#1A0B3D;font-size:15px;line-height:1.8"><p>رمز الدخول إلى حسابك${site ? ' في ' + esc(site) : ''}:</p><p style="font-size:30px;font-weight:700;letter-spacing:6px;margin:8px 0" dir="ltr">${code}</p><p style="color:#6b6385">صالح لمدة عشر دقائق. إن لم تطلب هذا الرمز فتجاهل الرسالة.</p></div>`,
      `رمز الدخول إلى حسابك${site ? ' في ' + site : ''}: ${code}\nصالح لمدة عشر دقائق. إن لم تطلب هذا الرمز فتجاهل الرسالة.`);
    sent = m.ok;
  }
  if (!sent) {
    await rpc.rpc('najm_site_otp_fail', { p_secret: SECRET(), p_id: r.id });
    return json({ error: 'send_failed' }, 502);
  }
  return json({ ok: true, ...extra, ticket: r.id, ttl: 600, to: maskTarget(target) });
}
