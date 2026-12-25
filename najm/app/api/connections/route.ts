import { sbServer, sbAnon } from '@/lib/supabase/server';
import { verifyGitlab } from '@/lib/gitlab';
import { verifyBitbucket } from '@/lib/bitbucket';
import { connection, sendSlack, sendTelegram, sendResend, sendSms, SLACK_URL, verifyGithub, verifyStripe, verifyTelegram, verifyResend, verifyTwilio, verifyHubspot, verifyOdoo, odooUrl, verifySendgrid, verifyMailgun, sendSendgrid, sendMailgun, type Kind } from '@/lib/connections';
import { allowStrict } from '@/lib/rateLimit';
import { verifyPaypal } from '@/lib/paypalPay';

export const dynamic = 'force-dynamic';

async function access(projectId: unknown) {
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner,name').eq('id', projectId).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== auth.user.id && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  return { s, uid: auth.user.id, p };
}

/** GET ?project=: connected services and their public details (never the credentials). */
export async function GET(req: Request) {
  const c = await access(new URL(req.url).searchParams.get('project'));
  if (c instanceof Response) return c;
  const { data, error } = await c.s.rpc('najm_connections_list', { p_project: c.p.id });
  if (error) return Response.json({ error: 'NOT_READY' }, { status: 503 });
  return Response.json({ connections: data || [] });
}

/** POST {project, action: save|remove|test, kind, ...credentials}. Credentials are verified with the service first. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const c = await access(b.project);
  if (c instanceof Response) return c;
  const kind = b.kind as Kind;
  if (!['telegram', 'slack', 'stripe', 'github', 'resend', 'twilio', 'hubspot', 'odoo', 'gitlab', 'bitbucket', 'sendgrid', 'mailgun', 'paypal'].includes(kind)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  if (!(await allowStrict('conn:' + c.uid, 600, 20))) return Response.json({ error: 'RATE' }, { status: 429 });

  if (b.action === 'remove') {
    const { error } = await c.s.rpc('najm_connection_remove', { p_project: c.p.id, p_kind: kind });
    return Response.json({ ok: !error });
  }
  if (b.action === 'test') {
    const msg = `اختبار من نجم: هذا المشروع «${c.p.name}» متصل الآن، وستصلك هنا التنبيهات التي تختارها في الأتمتة.`;
    if (kind === 'telegram') { const k = await connection<{ token: string; chat: string }>(c.p.id, 'telegram'); return Response.json({ ok: !!k && (await sendTelegram(k.token, k.chat, msg)) }); }
    if (kind === 'slack') { const k = await connection<{ url: string }>(c.p.id, 'slack'); return Response.json({ ok: !!k && (await sendSlack(k.url, msg)) }); }
    if (kind === 'resend' || kind === 'twilio' || kind === 'sendgrid' || kind === 'mailgun') {
      const { data: me } = await c.s.from('najm_profiles').select('phone').eq('id', c.uid).maybeSingle();
      const { data: au } = await c.s.auth.getUser();
      if (kind === 'resend') { const k = await connection<{ key: string; from: string }>(c.p.id, 'resend'); const to = au.user?.email || ''; return Response.json({ ok: !!k && !!to && (await sendResend(k.key, k.from, to, 'اختبار من نجم', `<p dir="rtl">${msg}</p>`, msg, c.p.name)) }); }
      if (kind === 'sendgrid') { const k = await connection<{ key: string; from: string }>(c.p.id, 'sendgrid'); const to = au.user?.email || ''; return Response.json({ ok: !!k && !!to && (await sendSendgrid(k.key, k.from, to, 'اختبار من نجم', `<p dir="rtl">${msg}</p>`, msg, c.p.name)) }); }
      if (kind === 'mailgun') { const k = await connection<{ key: string; domain: string; region: string; from: string }>(c.p.id, 'mailgun'); const to = au.user?.email || ''; return Response.json({ ok: !!k && !!to && (await sendMailgun(k.key, k.domain, k.region, k.from, to, 'اختبار من نجم', `<p dir="rtl">${msg}</p>`, msg, c.p.name)) }); }
      const k = await connection<{ sid: string; token: string; from: string }>(c.p.id, 'twilio'); const to = String(me?.phone || '').replace(/[^+\d]/g, '');
      return Response.json({ ok: !!k && /^\+\d{8,15}$/.test(to) && (await sendSms(k.sid, k.token, k.from, to, msg)), error: /^\+\d{8,15}$/.test(to) ? undefined : 'NO_PHONE' });
    }
    return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  }
  if (b.action !== 'save') return Response.json({ error: 'BAD_INPUT' }, { status: 400 });

  let value: Record<string, string>, info: Record<string, unknown>;
  if (kind === 'telegram') {
    const token = String(b.token || '').trim(), chat = String(b.chat || '').trim();
    const v = await verifyTelegram(token, chat);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { token, chat }; info = v.info;
  } else if (kind === 'slack') {
    const url = String(b.url || '').trim();
    if (!SLACK_URL.test(url)) return Response.json({ error: 'SLACK_URL' }, { status: 400 });
    value = { url }; info = { hint: '…' + url.slice(-6) };
  } else if (kind === 'github') {
    const token = String(b.token || '').trim(), repo = String(b.repo || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''), branch = String(b.branch || 'main').trim() || 'main';
    const v = await verifyGithub(token, repo, branch);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { token, repo: String(v.info.repo), branch }; info = v.info;
  } else if (kind === 'resend') {
    const key = String(b.key || '').trim(), from = String(b.from || '').trim().toLowerCase();
    const v = await verifyResend(key, from);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { key, from }; info = v.info;
  } else if (kind === 'paypal') {
    const id = String(b.id || '').trim(), sec = String(b.secret || '').trim(), mode = b.mode === 'sandbox' ? 'sandbox' : 'live';
    const v = await verifyPaypal(id, sec, mode);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { id, secret: sec, mode }; info = v.info;
  } else if (kind === 'sendgrid') {
    const key = String(b.key || '').trim(), from = String(b.from || '').trim().toLowerCase();
    const v = await verifySendgrid(key, from);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { key, from }; info = v.info;
  } else if (kind === 'mailgun') {
    const key = String(b.key || '').trim(), domain = String(b.domain || '').trim().toLowerCase(), region = b.region === 'eu' ? 'eu' : 'us', from = String(b.from || '').trim().toLowerCase();
    const v = await verifyMailgun(key, domain, region, from);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { key, domain, region, from }; info = v.info;
  } else if (kind === 'twilio') {
    const sid = String(b.sid || '').trim(), token = String(b.token || '').trim(), from = String(b.from || '').trim();
    const v = await verifyTwilio(sid, token, from);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { sid, token, from }; info = v.info;
  } else if (kind === 'hubspot') {
    const token = String(b.token || '').trim();
    const v = await verifyHubspot(token);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { token }; info = v.info;
  } else if (kind === 'bitbucket') {
    const token = String(b.token || '').trim(), repo = String(b.repo || '').trim().replace(/^https:\/\/bitbucket\.org\//, '').replace(/\.git$/, '').replace(/\/+$/, ''), branch = String(b.branch || 'main').trim() || 'main';
    const v = await verifyBitbucket(token, repo, branch);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { token, repo: String(v.info.repo), branch }; info = v.info;
  } else if (kind === 'gitlab') {
    const token = String(b.token || '').trim(), repo = String(b.repo || '').trim().replace(/^https:\/\/gitlab\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, ''), branch = String(b.branch || 'main').trim() || 'main';
    const v = await verifyGitlab(token, repo, branch);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { token, repo: String(v.info.repo), branch }; info = v.info;
  } else if (kind === 'odoo') {
    const url = odooUrl(String(b.url || '').trim()) || '', db = String(b.db || '').trim(), user = String(b.user || '').trim(), key = String(b.key || '').trim();
    const v = await verifyOdoo(url, db, user, key);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { url, db, user, key }; info = v.info;
  } else {
    const key = String(b.key || '').trim();
    const v = await verifyStripe(key);
    if (!v.ok) return Response.json({ error: v.error }, { status: 400 });
    value = { key }; info = v.info;
  }
  const { error } = await sbAnon().rpc('najm_connection_save', { p_secret: secret, p_project: c.p.id, p_kind: kind, p_value: value, p_info: info, p_actor: c.uid });
  return error ? Response.json({ error: 'FAILED' }, { status: 500 }) : Response.json({ ok: true, info });
}
