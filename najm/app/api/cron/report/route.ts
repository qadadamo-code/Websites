import { sbAnon } from '@/lib/supabase/server';
import { aiReport } from '@/lib/report';
import { waNotify, waReady } from '@/lib/wa';
import { mailReady, sendMail } from '@/lib/mail';
import { expiryMail, lowStarsMail, reportMail } from '@/lib/ownerMail';
import { LOW_DEFAULT } from '@/lib/lowStars';
import { sweepStripe } from '@/lib/stripePay';
import { sweepPaypal } from '@/lib/paypalPay';
import { siteUrl } from '@/lib/env';

export const maxDuration = 300;

// Nightly job (vercel.json, 20:00 UTC = 10 PM Cairo). Every channel switches on by itself once its env vars exist:
// WhatsApp (WA_TOKEN, WA_PHONE_ID) and email (SMTP_HOST, SMTP_USER, SMTP_PASS). Until then those steps are skipped quietly.
export async function GET(req: Request) {
  const secret = process.env.NAJM_CRON_SECRET || '';
  const cron = process.env.CRON_SECRET || '';
  if (!secret || cron.length < 16 || req.headers.get('authorization') !== `Bearer ${cron}`) return new Response('unauthorized', { status: 401 });
  const weekly = new Date().getUTCDay() === 4; // Thursday night = weekly summary too (Egyptian weekend starts Friday)
  const sb = sbAnon();
  const wa = waReady(), mail = mailReady();
  let done = 0, mailed = 0, waSent = 0;
  const { data: targets } = wa ? await sb.rpc('najm_wa_report_targets', { p_secret: secret }) : { data: null };
  const { data: emails } = mail ? await sb.rpc('najm_cron_report_emails', { p_secret: secret }) : { data: null }; // null before schema v28: email is skipped
  // the owners' chosen retention: older visitor messages, clicks, visits, bookings and click maps go (absent before schema v58)
  await sb.rpc('najm_retention_sweep', { p_secret: secret });
  await sb.rpc('najm_trial_sweep', { p_secret: secret });
  // platform housekeeping: short-lived records past their days (rules and days in the admin console, absent before schema v75)
  await sb.rpc('najm_housekeeping_run', { p_secret: secret });
  for (const period of weekly ? (['day', 'week'] as const) : (['day'] as const)) {
    const { data, error } = await sb.rpc('najm_cron_digest', { p_secret: secret, p_hours: period === 'week' ? 168 : 24 });
    if (error) return Response.json({ error: error.message }, { status: 500 });
    for (const row of data || []) {
      const r = await aiReport(row.name, row.memory, row.events || [], period);
      await sb.rpc('najm_cron_save', { p_secret: secret, p_project: row.project_id, p_body: r.body, p_stats: r.stats, p_period: period });
      if (wa) {
        const t = (targets || []).find((x: { project_id: string }) => x.project_id === row.project_id);
        if (t && (await waNotify(t.phone, `*نجم:* ${period === 'week' ? 'تقرير الأسبوع' : 'تقرير الليلة'} لـ ${row.name}\n\n${r.body}`)).ok) waSent++;
      }
      if (mail) {
        const m = ((emails || []) as { project_id: string; email: string; full_name: string | null }[]).find((x) => x.project_id === row.project_id);
        if (m) { const e = reportMail(row.name, row.project_id, period, r.body, m.full_name); if ((await sendMail(m.email, e.subject, e.html, e.text)).ok) mailed++; }
      }
      done++;
    }
  }
  const { data: backedUp } = await sb.rpc('najm_cron_backup', { p_secret: secret }); // null before schema v32
  const { data: archived } = await sb.rpc('najm_cron_archive', { p_secret: secret });
  const { data: expiry } = await sb.rpc('najm_cron_expiry', { p_secret: secret }); // in-site reminder 3 days before a plan ends
  const { data: overdue } = await sb.rpc('najm_cron_overdue', { p_secret: secret }); // null before schema v78: unpaid-order notices are skipped
  const alerts = mail ? await accountMails(secret) : 0;
  const flows = await scheduledFlows(secret);
  const agents = await scheduledAgents(secret);
  const stripe = await sweepStripe(); // Stripe orders whose customer never came back to the order page
  const paypal = await sweepPaypal(); // the same for PayPal: approved orders are captured here
  const carts = mail ? await cartReminders(secret) : 0;
  // one health sample for the status history even when nobody opens the status page
  await fetch(new URL('/api/status', req.url), { cache: 'no-store' }).catch(() => null);
  return Response.json({ ok: true, reports: done, whatsapp: waSent, emails: mailed, archived, expiry, overdue, alerts, backups: backedUp, flows, agents, stripe, paypal, carts });
}

/** Low-balance and plan-expiry emails, each once per occasion (claimed before sending, released if sending fails). */
async function accountMails(secret: string) {
  const sb = sbAnon();
  const { data, error } = await sb.rpc('najm_cron_mail_due', { p_secret: secret, p_low: LOW_DEFAULT });
  if (error || !data) return 0;
  let n = 0;
  for (const u of data as { user_id: string; email: string; full_name: string | null; kind: string; key: string; credits: number; plan: string; plan_expires_at: string }[]) {
    const { data: mine } = await sb.rpc('najm_mail_claim', { p_secret: secret, p_user: u.user_id, p_kind: u.kind, p_key: u.key });
    if (!mine) continue;
    const m = u.kind === 'low' ? lowStarsMail(u.credits, u.full_name) : expiryMail(u.plan, u.plan_expires_at, u.full_name);
    const r = await sendMail(u.email, m.subject, m.html, m.text);
    if (r.ok) n++; else await sb.rpc('najm_mail_release', { p_secret: secret, p_user: u.user_id, p_kind: u.kind, p_key: u.key });
  }
  return n;
}

/** Project AI agents due tonight (daily, or weekly on today's weekday), five at a time, within the job's time. */
async function scheduledAgents(secret: string) {
  // one reminder per project for agent suggestions waiting more than a day (before schema v53 this call fails quietly)
  try { await sbAnon().rpc('najm_agent_pending_remind', { p_secret: secret }); } catch { /* not worth failing the job */ }
  const { data, error } = await sbAnon().rpc('najm_cron_agents', { p_secret: secret });
  if (error || !Array.isArray(data) || !data.length) return 0; // before schema v40, or nothing due
  const { runAgent } = await import('@/lib/agents');
  const ids = (data as { id: number }[]).map((x) => x.id), stopAt = Date.now() + 150_000;
  let n = 0;
  for (let i = 0; i < ids.length && Date.now() < stopAt; i += 5) {
    const rs = await Promise.all(ids.slice(i, i + 5).map((id) => runAgent(id, 'schedule', null).catch(() => null)));
    n += rs.filter((r) => r?.status === 'ok').length;
  }
  return n;
}

/** Nightly workflows ("every night" or "every week on a day"); each runs once per Cairo date. */
async function scheduledFlows(secret: string) {
  const { data, error } = await sbAnon().rpc('najm_cron_flows', { p_secret: secret });
  if (error || !Array.isArray(data)) return 0; // before schema v34
  const { fireFlows } = await import('@/lib/flows');
  const { cairoNow, weekday } = await import('@/lib/cairo');
  const today = cairoNow().ymd, wd = weekday(today);
  const projects = Array.from(new Set((data as { project_id: string }[]).map((x) => x.project_id)));
  let n = 0;
  for (const pid of projects) {
    // fireFlows runs every schedule flow of the project; flows set to another weekday are passed over by the condition below
    const runs = await fireFlows({ projectId: pid }, 'schedule', { weekday: wd, today }, { key: 'day:' + today });
    n += runs.filter((r) => r.status === 'ok' || r.status === 'partial').length;
  }
  return n;
}

/** One reminder, by email, to customers who left their cart at the payment page and ticked "remind me". */
async function cartReminders(secret: string) {
  const { data, error } = await sbAnon().rpc('najm_cart_reminders', { p_secret: secret }); // null before schema v44
  if (error || !data) return 0;
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
  let n = 0;
  for (const c of data as { email: string; name: string | null; items: { name: string; qty: number; variant?: string }[]; total: number; currency: string; site: string; slug: string }[]) {
    const url = siteUrl(c.slug, '');
    const list = (c.items || []).slice(0, 10).map((i) => `${i.qty} × ${i.name}${i.variant ? ' (' + i.variant + ')' : ''}`);
    const subject = `${c.site}: سلتك ما زالت بانتظارك / Your cart is waiting`;
    const text = `${c.name ? 'مرحباً ' + c.name + '،' : 'مرحباً،'}\nلم يكتمل طلبك في ${c.site}:\n${list.join('\n')}\nالإجمالي: ${Number(c.total).toLocaleString('en-US')} ${c.currency}\nأكمل طلبك: ${url}\n\nYou asked us to remind you once about this cart. This is the only reminder.`;
    const html = `<div dir="rtl" style="font-family:system-ui,sans-serif;color:#1A0B3D;max-width:520px;margin:auto"><h2 style="margin:0 0 8px">${esc(c.site)}</h2><p>${c.name ? 'مرحباً ' + esc(c.name) + '،' : 'مرحباً،'} لم يكتمل طلبك:</p><ul>${list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p><b dir="ltr">${Number(c.total).toLocaleString('en-US')} ${esc(c.currency)}</b></p><p><a href="${esc(url)}" style="display:inline-block;background:#FCBB00;color:#1A0B3D;padding:12px 20px;border-radius:12px;font-weight:700;text-decoration:none">أكمل طلبك</a></p><p style="color:#8A82A0;font-size:12px" dir="ltr">You asked to be reminded once about this cart. This is the only reminder.</p></div>`;
    if ((await sendMail(c.email, subject, html, text)).ok) n++;
  }
  return n;
}
