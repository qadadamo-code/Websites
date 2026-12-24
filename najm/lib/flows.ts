import { sbAnon } from '@/lib/supabase/server';
import { waNotify, waReady } from '@/lib/wa';
import { mailReady, sendMail } from '@/lib/mail';
import { deliver } from '@/lib/hooks';
import { allowStrict } from '@/lib/rateLimit';
import { generateText } from 'ai';
import { FAST_MODEL, LIGHT_THINKING } from '@/lib/models';
import { siteUrl } from '@/lib/env';
import { plainReport, stats, type Ev } from '@/lib/report';

// NAJM Workflows: when something happens on a site (an order, a booking, a payment, a new row in a table, a nightly
// time, or a call to the flow's own address), check the flow's conditions and run its actions in order.
// Every run is logged step by step; the same event runs a flow only once (run key); test runs are marked and send
// nothing outside Najm. Actions only reach the site's owner, the customer who filled the form, or a URL the owner set.

export const TRIGGERS = ['order', 'booking', 'review', 'contact', 'payment', 'record', 'schedule', 'webhook', 'signup'] as const;
export type TriggerType = (typeof TRIGGERS)[number];
export const OPS = ['eq', 'neq', 'gt', 'lt', 'contains', 'exists', 'empty'] as const;
export type Cond = { field: string; op: (typeof OPS)[number]; value?: string };
export type Leaf =
  | { type: 'notify'; title: string; body: string }
  | { type: 'email'; to: 'owner' | 'customer'; subject: string; body: string }
  | { type: 'whatsapp'; body: string }
  | { type: 'webhook'; url: string }
  | { type: 'telegram'; body: string }
  | { type: 'slack'; body: string }
  /** A text message through the owner's own Twilio account, to the owner or to the customer's phone in the event. */
  | { type: 'sms'; to: 'owner' | 'customer'; body: string }
  /** Adds or updates the customer as a contact in the owner's HubSpot. */
  | { type: 'hubspot' }
  /** A lead in the owner's Odoo CRM (or a contact when CRM is not installed). */
  | { type: 'odoo' }
  | { type: 'record'; collection: string; fields: Record<string, string> }
  /** Emails the printable invoice of a paid or cash-on-delivery order (order and payment triggers); later steps use {{invoice_url}}. */
  | { type: 'invoice'; to: 'owner' | 'customer'; body: string }
  /** A summary of the site's last day or week (orders, revenue, bookings, visits, reviews) for the owner; later steps use {{report}}. */
  | { type: 'report'; period: 'day' | 'week'; via: 'notify' | 'email' }
  /** Wait, then carry on with the next steps (top level only). */
  | { type: 'wait'; minutes: number }
  /** Repeat one step for each item of a list in the event (such as the order's items), at most "max" times. */
  | { type: 'repeat'; field: string; max: number; step: SendLeaf }
  /** Ask AI to write a short text from the event; later steps use it as {{ai}} (or the name in "save"). Paid in stars. */
  | { type: 'ai'; prompt: string; save: string }
  /** Stop here until the owner approves inside Najm (top level only); a rejection or 7 days with no answer ends the run. */
  | { type: 'approve'; title: string }
  /** Call an outside service with one of the owner's saved keys (Integrations, service keys); the reply is kept for later steps under "save". */
  | { type: 'api'; secret: string; method: string; path: string; body: string; save: string };
/** A step that does something once (no wait, no repeat, no AI, no approval). */
export type SendLeaf = Exclude<Leaf, { type: 'wait' } | { type: 'repeat' } | { type: 'ai' } | { type: 'approve' } | { type: 'api' }>;
/** A fork: if the conditions hold, run "then", otherwise "else" (one level deep, no fork inside a fork). */
export type Branch = { type: 'branch'; conditions: Cond[]; then: Leaf[]; else: Leaf[] };
export type Action = Leaf | Branch;
export type Trigger = { type: TriggerType; collection?: string; ops?: ('add' | 'update')[]; weekday?: number | null };
export type Flow = { id: number; name: string; trigger: Trigger; conditions: Cond[]; actions: Action[]; version?: number };
export type Step = { i: number; type: string; ok: boolean; skipped?: boolean; note?: string; tries?: number };
type Project = { id: string; name: string; slug: string | null; owner: string };
type Targets = { project: Project; owner_email: string | null; owner_phone: string | null; flows: Flow[] } | null;

const MAX_ACTIONS = 8; // top-level steps
const MAX_LEAVES = 12; // all sending steps, inside forks included
const MAX_BRANCHES = 3;
const MAX_WAITS = 2, MAX_WAIT_MIN = 7 * 24 * 60, MAX_REPEAT = 20, MAX_AI = 2, MAX_APPROVALS = 2, MAX_API = 3;
/** Stars for one AI step in an automation run (paid by the owner). */
export const FLOW_AI_CREDITS = 20;
const CUSTOMER_MAIL_TRIGGERS = new Set<TriggerType>(['order', 'booking', 'contact', 'review', 'payment', 'record', 'signup']);
/** Only these events carry an order reference, so only they can send its invoice. */
export const INVOICE_TRIGGERS = new Set<TriggerType>(['order', 'payment']);
const REF_RE = /^nj[a-z0-9]{10,20}$/;
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;
const COLL_RE = /^[a-z0-9_]{1,40}$/;
const s = (v: unknown, n: number) => String(v ?? '').slice(0, n);

/** Cleans what the editor or the AI sends: unknown keys and types are dropped, sizes are capped. */
export function cleanFlow(f: unknown): Omit<Flow, 'id'> | null {
  const o = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
  const t = (o.trigger && typeof o.trigger === 'object' ? o.trigger : {}) as Record<string, unknown>;
  if (!TRIGGERS.includes(t.type as TriggerType)) return null;
  const trigger: Trigger = { type: t.type as TriggerType };
  if (trigger.type === 'record') {
    const c = s(t.collection, 40).toLowerCase();
    if (!COLL_RE.test(c) || c.startsWith('my_')) return null;
    trigger.collection = c;
    const ops = Array.isArray(t.ops) ? (t.ops as unknown[]).filter((x): x is 'add' | 'update' => x === 'add' || x === 'update') : ['add' as const];
    trigger.ops = ops.length ? Array.from(new Set(ops)) : ['add'];
  }
  if (trigger.type === 'schedule') trigger.weekday = Number.isInteger(t.weekday) && (t.weekday as number) >= 0 && (t.weekday as number) <= 6 ? (t.weekday as number) : null;
  const conditions = (Array.isArray(o.conditions) ? o.conditions : []).slice(0, 6).map((c): Cond | null => {
    const x = (c || {}) as Record<string, unknown>;
    const field = s(x.field, 60).trim();
    if (!field || !OPS.includes(x.op as Cond['op'])) return null;
    return { field, op: x.op as Cond['op'], value: s(x.value, 200) };
  }).filter((c): c is Cond => !!c);
  const sendLeaf = (a: unknown): SendLeaf | null => {
    const x = (a || {}) as Record<string, unknown>;
    switch (x.type) {
      case 'notify': return { type: 'notify', title: s(x.title, 120) || 'تنبيه', body: s(x.body, 1000) };
      case 'email': {
        const to = x.to === 'customer' && CUSTOMER_MAIL_TRIGGERS.has(trigger.type) ? 'customer' : 'owner';
        return { type: 'email', to, subject: s(x.subject, 150) || 'نجم', body: s(x.body, 3000) };
      }
      case 'whatsapp': return { type: 'whatsapp', body: s(x.body, 1500) };
      case 'telegram': return { type: 'telegram', body: s(x.body, 3000) };
      case 'slack': return { type: 'slack', body: s(x.body, 3000) };
      case 'sms': return { type: 'sms', to: x.to === 'customer' && CUSTOMER_MAIL_TRIGGERS.has(trigger.type) ? 'customer' : 'owner', body: s(x.body, 600) };
      case 'hubspot': return { type: 'hubspot' };
      case 'invoice': return INVOICE_TRIGGERS.has(trigger.type) ? { type: 'invoice', to: x.to === 'owner' ? 'owner' : 'customer', body: s(x.body, 1500) } : null;
      case 'report': return { type: 'report', period: x.period === 'week' ? 'week' : 'day', via: x.via === 'email' ? 'email' : 'notify' };
      case 'odoo': return { type: 'odoo' };
      case 'webhook': { const u = s(x.url, 500).trim(); return /^https:\/\/[^\s]+$/i.test(u) ? { type: 'webhook', url: u } : null; }
      case 'record': {
        const c = s(x.collection, 40).toLowerCase();
        if (!COLL_RE.test(c) || c.startsWith('my_')) return null;
        const fields: Record<string, string> = {};
        for (const [k, v] of Object.entries((x.fields && typeof x.fields === 'object' ? x.fields : {}) as Record<string, unknown>).slice(0, 20)) {
          if (/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(k)) fields[k] = s(v, 500);
        }
        return { type: 'record', collection: c, fields };
      }
      default: return null;
    }
  };
  let waits = 0, ais = 0, approvals = 0, apis = 0;
  const leaf = (a: unknown, top = false): Leaf | null => {
    const x = (a || {}) as Record<string, unknown>;
    if (x.type === 'approve') {
      if (!top || approvals >= MAX_APPROVALS) return null;
      approvals++;
      return { type: 'approve', title: s(x.title, 160).trim() || 'موافقة' };
    }
    if (x.type === 'ai') {
      const prompt = s(x.prompt, 1500).trim(), save = s(x.save, 20).trim() || 'ai';
      if (!prompt || ais >= MAX_AI || !/^[a-z_]{1,20}$/.test(save)) return null;
      ais++;
      return { type: 'ai', prompt, save };
    }
    if (x.type === 'api') {
      const secret = s(x.secret, 40).trim().toUpperCase(), method = s(x.method, 6).toUpperCase(), save = s(x.save, 20).trim() || 'api';
      if (apis >= MAX_API || !/^[A-Z][A-Z0-9_]{1,39}$/.test(secret) || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method) || !/^[a-z_]{1,20}$/.test(save)) return null;
      const path = s(x.path, 300).trim();
      if (path && !path.startsWith('/')) return null;
      apis++;
      return { type: 'api', secret, method, path, body: method === 'GET' || method === 'DELETE' ? '' : s(x.body, 3000), save };
    }
    if (x.type === 'wait') {
      const m = Math.round(Number(x.minutes));
      if (!top || waits >= MAX_WAITS || !isFinite(m) || m < 1) return null;
      waits++;
      return { type: 'wait', minutes: Math.min(m, MAX_WAIT_MIN) };
    }
    if (x.type === 'repeat') {
      const field = s(x.field, 60).trim(), step = sendLeaf(x.step);
      if (!field || !/^[A-Za-z0-9_.]+$/.test(field) || !step || step.type === 'invoice' || step.type === 'report') return null; // once per run, never per item
      const max = Math.round(Number(x.max));
      return { type: 'repeat', field, max: isFinite(max) && max >= 1 ? Math.min(max, MAX_REPEAT) : 10, step };
    }
    return sendLeaf(a);
  };
  const conds = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 6).map((c): Cond | null => {
    const x = (c || {}) as Record<string, unknown>;
    const field = s(x.field, 60).trim();
    if (!field || !OPS.includes(x.op as Cond['op'])) return null;
    return { field, op: x.op as Cond['op'], value: s(x.value, 200) };
  }).filter((c): c is Cond => !!c);
  let leaves = 0, branches = 0;
  const take = (v: unknown, max: number) => (Array.isArray(v) ? v : []).slice(0, max).map((a) => leaf(a)).filter((a): a is Leaf => !!a && leaves++ < MAX_LEAVES);
  const actions = (Array.isArray(o.actions) ? o.actions : []).slice(0, MAX_ACTIONS).map((a): Action | null => {
    const x = (a || {}) as Record<string, unknown>;
    if (x.type !== 'branch') { const l = leaf(a, true); return l && (l.type === 'wait' || l.type === 'approve' || leaves++ < MAX_LEAVES) ? l : null; }
    if (branches >= MAX_BRANCHES) return null;
    const cs = conds(x.conditions);
    if (!cs.length) return null;
    const b: Branch = { type: 'branch', conditions: cs, then: take(x.then, MAX_ACTIONS), else: take(x.else, MAX_ACTIONS) };
    if (!b.then.length && !b.else.length) return null;
    branches++;
    return b;
  }).filter((a): a is Action => !!a);
  if (!actions.length || !leaves) return null;
  while (actions.length && (actions[actions.length - 1].type === 'wait' || actions[actions.length - 1].type === 'approve')) actions.pop(); // a wait or an approval at the end does nothing
  return { name: s(o.name, 80).trim() || 'أتمتة', trigger, conditions, actions };
}

/** Reads "a.b.c" from the event data. */
export function getField(data: Record<string, unknown>, path: string): unknown {
  let cur: unknown = data;
  for (const k of path.split('.')) { if (cur && typeof cur === 'object' && k in (cur as object)) cur = (cur as Record<string, unknown>)[k]; else return undefined; }
  return cur;
}

const asText = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function matches(conds: Cond[], data: Record<string, unknown>): boolean {
  return conds.every((c) => {
    const v = getField(data, c.field), t = asText(v).trim(), want = (c.value ?? '').trim();
    switch (c.op) {
      case 'exists': return t !== '';
      case 'empty': return t === '';
      case 'eq': return t.toLowerCase() === want.toLowerCase();
      case 'neq': return t.toLowerCase() !== want.toLowerCase();
      case 'contains': return t.toLowerCase().includes(want.toLowerCase());
      case 'gt': case 'lt': {
        const a = Number(t), b = Number(want);
        if (!isFinite(a) || !isFinite(b) || t === '' || want === '') return false;
        return c.op === 'gt' ? a > b : a < b;
      }
    }
  });
}

/** {{name}}, {{items}}, {{total}}, {{site}}, {{date}} ... filled from the event. Unknown names become empty. */
export function fill(tpl: string, data: Record<string, unknown>, max = 3000): string {
  return tpl.replace(/\{\{\s*([A-Za-z0-9_.]{1,60})\s*\}\}/g, (_, k: string) => {
    const v = getField(data, k);
    if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' && 'name' in x ? `${(x as { qty?: number }).qty ?? 1} × ${(x as { name: string }).name}` : asText(x))).join('، ').slice(0, 600);
    return asText(v).slice(0, 600);
  }).slice(0, max);
}

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
function mailHtml(body: string, site: string, link?: string) {
  // only Najm's own link (such as the invoice address) becomes clickable; addresses typed by visitors stay plain text
  const linked = link ? esc(body).split(esc(link)).join(`<a href="${esc(link)}" style="color:#5B2BD9">${esc(link)}</a>`) : esc(body);
  return `<div dir="auto" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.7;color:#1A0B3D;white-space:pre-wrap">${linked}</div><p style="margin-top:22px;font:12px Tahoma,Arial;color:#8a84a3">${esc(site)} · Najm</p>`;
}

async function retry<T extends { ok: boolean }>(fn: () => Promise<T>, tries: number): Promise<T & { tries: number }> {
  let r = await fn(), n = 1;
  while (!r.ok && n < tries) { await new Promise((ok) => setTimeout(ok, 800 * n * n)); r = await fn(); n++; }
  return { ...r, tries: n };
}

/** Runs one flow on one event. In a test run nothing leaves Najm: each outside step says what it would have done. */
export async function runFlow(flow: Flow, ctx: { project: Project; ownerEmail: string | null; ownerPhone: string | null; data: Record<string, unknown>; key: string | null; test?: boolean; from?: number; resumed?: boolean | 'approval' }): Promise<{ status: string; steps: Step[]; runId: number | null }> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return { status: 'off', steps: [], runId: null };
  const sb = sbAnon();
  const t0 = Date.now();
  const data: Record<string, unknown> = { site: ctx.project.name, date: new Date().toISOString().slice(0, 10), ...ctx.data };
  const { data: runId } = await sb.rpc('najm_flow_run_start', { p_secret: secret, p_flow: flow.id, p_key: ctx.key, p_test: !!ctx.test, p_input: data });
  if (!runId) return { status: 'duplicate', steps: [], runId: null }; // this event already ran this flow, or the daily cap is reached
  const steps: Step[] = [];
  if (!matches(flow.conditions || [], data)) {
    await sb.rpc('najm_flow_run_end', { p_secret: secret, p_run: runId, p_status: 'skipped', p_steps: [{ i: 0, type: 'conditions', ok: true, skipped: true, note: 'conditions not met' }], p_ms: Date.now() - t0 });
    return { status: 'skipped', steps, runId };
  }
  // One email to the owner or to the customer of the event: the owner's own sender when connected, otherwise Najm's mailbox.
  const mailStep = async (i: number, type: string, who: 'owner' | 'customer', to: string, subj: string, body: string, link?: string) => {
    if (!EMAIL_RE.test(to)) { steps.push({ i, type, ok: false, note: who === 'customer' ? 'no customer email in the event' : 'owner has no email' }); return; }
    if (ctx.test) { steps.push({ i, type, ok: true, skipped: true, note: `test: would email the ${who}` }); return; }
    const { ownerMailer } = await import('@/lib/connections');
    const rs = await ownerMailer(ctx.project.id);
    if (!rs && !mailReady()) { steps.push({ i, type, ok: false, note: 'email is not set up yet' }); return; }
    if (who === 'customer' && !(await allowStrict('flowmail:' + ctx.project.id, 86400, 200))) { steps.push({ i, type, ok: false, note: 'daily customer email limit reached' }); return; }
    const r = rs
      ? await retry(async () => ({ ok: await rs(to, subj, mailHtml(body, ctx.project.name, link), body + `\n\n${ctx.project.name}`, ctx.project.name) }), 2)
      : await retry(() => sendMail(to, subj, mailHtml(body, ctx.project.name, link), body + `\n\n${ctx.project.name} · Najm`), 2);
    steps.push({ i, type, ok: r.ok, tries: r.tries, note: r.ok ? `sent to the ${who}` : 'error' in r ? String(r.error) : 'failed' });
  };
  const doLeaf = async (a: SendLeaf, i: number, d: Record<string, unknown> = data): Promise<void> => {
    try {
      if (a.type === 'notify') {
        const title = fill(a.title, d, 120), body = fill(a.body, d, 1000);
        if (!ctx.test) await sb.rpc('najm_flow_notify', { p_secret: secret, p_project: ctx.project.id, p_title: title, p_body: body });
        steps.push({ i, type: a.type, ok: true, note: ctx.test ? 'test: ' + title : title });
      } else if (a.type === 'email') {
        const to = a.to === 'customer' ? asText(getField(d, 'email')).trim() : ctx.ownerEmail || '';
        await mailStep(i, a.type, a.to, to, fill(a.subject, d, 150), fill(a.body, d));
      } else if (a.type === 'invoice') {
        const ref = asText(getField(d, 'ref')).trim();
        if (ctx.test) { data.invoice_url = d.invoice_url = siteUrl(ctx.project.slug || 'site', '/order/nj0000000000/invoice'); steps.push({ i, type: a.type, ok: true, skipped: true, note: `test: would email the invoice to the ${a.to}` }); return; }
        if (!ctx.project.slug || !REF_RE.test(ref)) { steps.push({ i, type: a.type, ok: false, note: 'no order reference in the event' }); return; }
        const { data: o } = await sb.rpc('najm_pay_status', { p_ref: ref });
        const st = o as { slug?: string; status?: string } | null;
        if (!st || st.slug !== ctx.project.slug.toLowerCase() || (st.status !== 'paid' && st.status !== 'cod')) { steps.push({ i, type: a.type, ok: false, note: 'the order is not paid or cash on delivery' }); return; }
        const url = siteUrl(ctx.project.slug, `/order/${ref}/invoice`);
        data.invoice_url = d.invoice_url = url;
        const intro = fill(a.body || (a.to === 'customer' ? 'شكراً لطلبك من {{site}}. هذه فاتورتك، تقدر تطبعها أو تحفظها PDF:' : 'فاتورة الطلب الجديد:'), d);
        const body = intro.includes(url) ? intro : intro + '\n\n' + url;
        const no = ref.slice(2, 10).toUpperCase();
        const to = a.to === 'customer' ? asText(getField(d, 'email')).trim() : ctx.ownerEmail || '';
        await mailStep(i, a.type, a.to, to, a.to === 'customer' ? `فاتورتك من ${ctx.project.name} #${no}` : `فاتورة الطلب #${no}`, body, url);
      } else if (a.type === 'report') {
        // read-only counts of the site's activity, then the same plain summary the nightly report starts from
        const { data: r, error } = await sb.rpc('najm_flow_report_events', { p_secret: secret, p_project: ctx.project.id, p_hours: a.period === 'week' ? 168 : 24 });
        if (error || !r) { steps.push({ i, type: a.type, ok: false, note: error && /does not exist|could not find/i.test(error.message) ? 'needs the latest database update' : 'could not read the site activity' }); return; }
        const rr = r as { visits?: number; events?: Ev[] };
        const text = plainReport(ctx.project.name, { ...stats(rr.events || []), visits: Number(rr.visits) || 0 }, a.period);
        data.report = d.report = text;
        if (a.via === 'email') { await mailStep(i, a.type, 'owner', ctx.ownerEmail || '', (a.period === 'week' ? 'ملخص الأسبوع: ' : 'ملخص اليوم: ') + ctx.project.name, text); return; }
        if (!ctx.test) {
          const { error: notificationError } = await sb.rpc('najm_flow_notify', { p_secret: secret, p_project: ctx.project.id, p_title: a.period === 'week' ? 'ملخص الأسبوع' : 'ملخص اليوم', p_body: text.slice(0, 1000) });
          if (notificationError) { steps.push({ i, type: a.type, ok: false, note: 'could not send the report notification' }); return; }
        }
        steps.push({ i, type: a.type, ok: true, note: (ctx.test ? 'test: ' : '') + text.split('\n')[1]?.slice(0, 80) });
      } else if (a.type === 'whatsapp') {
        if (!ctx.ownerPhone) { steps.push({ i, type: a.type, ok: false, note: 'owner has no phone' }); return; }
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would message the owner' }); return; }
        if (!waReady()) { steps.push({ i, type: a.type, ok: false, note: 'WhatsApp is not set up yet' }); return; }
        const r = await retry(() => waNotify(ctx.ownerPhone!, fill(a.body, d, 1500)), 2);
        steps.push({ i, type: a.type, ok: r.ok, tries: r.tries });
      } else if (a.type === 'telegram' || a.type === 'slack') {
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would post to ' + a.type }); return; }
        const { connection, sendTelegram, sendSlack } = await import('@/lib/connections');
        const text = fill(a.body, d, 3000);
        let ok = false;
        if (a.type === 'telegram') { const k = await connection<{ token: string; chat: string }>(ctx.project.id, 'telegram'); if (!k) { steps.push({ i, type: a.type, ok: false, note: 'Telegram is not connected' }); return; } ok = (await retry(async () => ({ ok: await sendTelegram(k.token, k.chat, text) }), 2)).ok; }
        else { const k = await connection<{ url: string }>(ctx.project.id, 'slack'); if (!k) { steps.push({ i, type: a.type, ok: false, note: 'Slack is not connected' }); return; } ok = (await retry(async () => ({ ok: await sendSlack(k.url, text) }), 2)).ok; }
        steps.push({ i, type: a.type, ok, note: ok ? 'sent' : 'sending failed' });
      } else if (a.type === 'sms') {
        const to = (a.to === 'customer' ? asText(getField(d, 'phone')) : ctx.ownerPhone || '').replace(/[^+\d]/g, '');
        const intl = to.startsWith('+') ? to : to.startsWith('00') ? '+' + to.slice(2) : '';
        if (!/^\+\d{8,15}$/.test(intl)) { steps.push({ i, type: a.type, ok: false, note: a.to === 'customer' ? 'no international customer phone in the event' : 'owner has no phone' }); return; }
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would text the ' + a.to }); return; }
        const { connection, sendSms } = await import('@/lib/connections');
        const k = await connection<{ sid: string; token: string; from: string }>(ctx.project.id, 'twilio');
        if (!k) { steps.push({ i, type: a.type, ok: false, note: 'Twilio is not connected' }); return; }
        if (a.to === 'customer' && !(await allowStrict('flowsms:' + ctx.project.id, 86400, 200))) { steps.push({ i, type: a.type, ok: false, note: 'daily customer text limit reached' }); return; }
        const r = await retry(async () => ({ ok: await sendSms(k.sid, k.token, k.from, intl, fill(a.body, d, 600)) }), 2);
        steps.push({ i, type: a.type, ok: r.ok, tries: r.tries, note: r.ok ? 'sent to the ' + a.to : 'sending failed' });
      } else if (a.type === 'hubspot') {
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would add the contact to HubSpot' }); return; }
        const { connection, hubspotContact } = await import('@/lib/connections');
        const k = await connection<{ token: string }>(ctx.project.id, 'hubspot');
        if (!k) { steps.push({ i, type: a.type, ok: false, note: 'HubSpot is not connected' }); return; }
        const r = await hubspotContact(k.token, { email: asText(getField(d, 'email')), phone: asText(getField(d, 'phone')), name: asText(getField(d, 'name')), note: asText(getField(d, 'message') || getField(d, 'notes')) });
        steps.push({ i, type: a.type, ok: r.ok, note: r.note });
      } else if (a.type === 'odoo') {
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would add a lead in Odoo' }); return; }
        const { connection, odooLead } = await import('@/lib/connections');
        const k = await connection<{ url: string; db: string; user: string; key: string }>(ctx.project.id, 'odoo');
        if (!k) { steps.push({ i, type: a.type, ok: false, note: 'Odoo is not connected' }); return; }
        const r = await odooLead(k, { email: asText(getField(d, 'email')), phone: asText(getField(d, 'phone')), name: asText(getField(d, 'name')), note: asText(getField(d, 'message') || getField(d, 'notes')), title: (ctx.project.name + ' · ' + asText(getField(d, 'name'))).trim() });
        steps.push({ i, type: a.type, ok: r.ok, note: r.note });
      } else if (a.type === 'webhook') {
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would send to ' + new URL(a.url).host }); return; }
        const { data: tg } = await sb.rpc('najm_hook_targets', { p_secret: secret, p_slug: null, p_project: ctx.project.id });
        const hookSecret = (tg as { secret?: string } | null)?.secret || '';
        const body = JSON.stringify({ event: 'flow', flow: { id: flow.id, name: flow.name }, project: { id: ctx.project.id, name: ctx.project.name, slug: ctx.project.slug }, data: ctx.data, created_at: new Date().toISOString() });
        const r = await retry(async () => { const d = await deliver(a.url, body, hookSecret, 'flow'); return { ok: !d.error, ...d }; }, 3);
        steps.push({ i, type: a.type, ok: r.ok, tries: r.tries, note: r.error || 'HTTP ' + r.status });
      } else if (a.type === 'record') {
        const row: Record<string, string> = {};
        for (const [k, v] of Object.entries(a.fields)) row[k] = fill(v, d, 500);
        if (ctx.test) { steps.push({ i, type: a.type, ok: true, skipped: true, note: 'test: would add a row to ' + a.collection }); return; }
        const { error } = await sb.rpc('najm_flow_add_record', { p_secret: secret, p_project: ctx.project.id, p_collection: a.collection, p_data: row });
        steps.push({ i, type: a.type, ok: !error, note: error ? (/NAJM_INVALID:([^:]+):(\w+)/.exec(error.message)?.slice(1).join(' ') || 'failed') : 'added to ' + a.collection });
      }
    } catch (e) { steps.push({ i, type: a.type, ok: false, note: String((e as Error).message || e).slice(0, 120) }); }
  };
  let n = 0;
  // AI writes a short text from the event; it is kept in the run's data for the next steps. Paid once per run and step.
  const doAi = async (a: Extract<Leaf, { type: 'ai' }>, i: number) => {
    const prompt = fill(a.prompt, data, 2000);
    if (ctx.test) { data[a.save] = '(نص تجريبي يكتبه الذكاء الاصطناعي هنا)'; steps.push({ i, type: 'ai', ok: true, skipped: true, note: 'test: would ask AI, ' + FLOW_AI_CREDITS + ' stars' }); return; }
    const key = `flowai:${runId}:${i}`;
    const { data: paid, error: pe } = await sb.rpc('najm_flow_charge', { p_secret: secret, p_project: ctx.project.id, p_cost: FLOW_AI_CREDITS, p_key: key, p_reason: 'flow ai step ' + flow.id });
    if (pe || paid !== true) { data[a.save] = ''; steps.push({ i, type: 'ai', ok: false, note: pe ? 'could not charge' : 'not enough stars' }); return; }
    try {
      const { text } = await generateText({
        model: FAST_MODEL, providerOptions: LIGHT_THINKING, maxOutputTokens: 1500,
        system: 'You write one short text for a small business automation, in the language of the instruction. Reply with the text only: no markdown, no quotes, no explanations. Never invent prices, discounts, dates or promises that are not in the instruction.',
        prompt,
      });
      const out = text.replace(/<[^>]+>/g, '').trim().slice(0, 2000);
      if (!out) throw new Error('empty');
      data[a.save] = out;
      steps.push({ i, type: 'ai', ok: true, note: out.slice(0, 80) });
    } catch (e) {
      data[a.save] = '';
      await sb.rpc('najm_charge_refund', { p_secret: secret, p_user: ctx.project.owner, p_key: key, p_why: 'flow ai failed' });
      steps.push({ i, type: 'ai', ok: false, note: 'AI did not answer; stars returned (' + String((e as Error)?.message || e).slice(0, 60) + ')' });
    }
  };
  // An outside service with the owner's saved key: the key is added here, only under the address the owner set.
  // Values from the event go into the path URL-encoded, so a visitor's text cannot change where the call goes.
  const doApi = async (a: Extract<Leaf, { type: 'api' }>, i: number) => {
    if (ctx.test) { data[a.save] = {}; steps.push({ i, type: 'api', ok: true, skipped: true, note: `test: would call ${a.secret} ${a.method} ${a.path || '/'}` }); return; }
    try {
      const { secretUse, targetUrl, withKey } = await import('@/lib/secrets');
      const { assertPublicUrl, pinnedFetch, readCapped } = await import('@/lib/safeFetch');
      const sx = await secretUse({ project: ctx.project.id }, a.secret);
      if (!sx) { data[a.save] = null; steps.push({ i, type: 'api', ok: false, note: `no saved key named ${a.secret}` }); return; }
      if (!sx.methods.includes(a.method as typeof sx.methods[number])) { data[a.save] = null; steps.push({ i, type: 'api', ok: false, note: `${a.method} is not allowed for ${a.secret}` }); return; }
      const path = a.path.replace(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g, (_, k: string) => encodeURIComponent(asText(getField(data, k)).slice(0, 200)));
      const u = targetUrl(sx.base_url, path);
      if (!u) { data[a.save] = null; steps.push({ i, type: 'api', ok: false, note: 'the path leaves the saved address' }); return; }
      const headers: Record<string, string> = { 'user-agent': 'Najm-Flows/1.0', accept: 'application/json, text/plain, */*' };
      let body: string | undefined;
      if (a.body) {
        body = fill(a.body, data, 3000);
        let isJson = true; try { JSON.parse(body); } catch { isJson = false; }
        headers['content-type'] = isJson ? 'application/json' : 'text/plain; charset=utf-8';
        headers['content-length'] = String(Buffer.byteLength(body));
      }
      withKey(sx, u, headers);
      await assertPublicUrl(u.href);
      const r = await pinnedFetch(u, { method: a.method, headers, body, signal: AbortSignal.timeout(15000) });
      const raw = (await readCapped(r, 200_000));
      const text = sx.value.length >= 6 ? raw.split(sx.value).join('[hidden]') : raw;
      let out: unknown = text.slice(0, 4000);
      try { const j = JSON.parse(text); out = JSON.stringify(j).length <= 20000 ? j : text.slice(0, 4000); } catch { /* plain text */ }
      data[a.save] = out;
      steps.push({ i, type: 'api', ok: r.status >= 200 && r.status < 300, note: `${a.secret} ${a.method} ${u.pathname} → HTTP ${r.status}` });
    } catch (e) {
      data[a.save] = null;
      steps.push({ i, type: 'api', ok: false, note: /BLOCKED/.test(String((e as Error).message)) ? 'blocked address' : 'the service did not answer' });
    }
  };
  // one step, or one step per item of a list
  const runLeaf = async (l: Leaf) => {
    if (l.type === 'wait' || l.type === 'approve') return; // only at the top level, handled below
    if (l.type === 'ai') return doAi(l, n++);
    if (l.type === 'api') return doApi(l, n++);
    if (l.type !== 'repeat') return doLeaf(l, n++);
    const list = getField(data, l.field);
    const items = Array.isArray(list) ? list.slice(0, l.max) : [];
    steps.push({ i: n++, type: 'repeat', ok: true, note: `${items.length} × ${l.step.type}` });
    for (let k = 0; k < items.length; k++) await doLeaf(l.step, n++, { ...data, item: items[k], index: k + 1, count: items.length });
  };
  const acts = (flow.actions || []).slice(0, MAX_ACTIONS);
  if (ctx.resumed) steps.push({ i: n++, type: ctx.resumed === 'approval' ? 'approve' : 'wait', ok: true, note: ctx.resumed === 'approval' ? 'approved, carried on' : 'resumed after the wait' });
  for (let at = ctx.from || 0; at < acts.length; at++) {
    const a = acts[at];
    if (a.type === 'wait') {
      if (ctx.test) { steps.push({ i: n++, type: 'wait', ok: true, skipped: true, note: `test: would wait ${a.minutes} min` }); continue; }
      const { data: waitId, error } = await sb.rpc('najm_flow_wait_add', { p_secret: secret, p_flow: flow.id, p_kind: flow.trigger.type, p_key: ctx.key, p_data: data, p_from: at + 1, p_minutes: a.minutes });
      if (error || !waitId) { steps.push({ i: n++, type: 'wait', ok: false, note: 'could not schedule the rest' }); break; }
      steps.push({ i: n++, type: 'wait', ok: true, note: `continues in ${a.minutes} min` });
      const st = steps.every((x) => x.ok) ? 'waiting' : 'partial';
      await sb.rpc('najm_flow_run_end', { p_secret: secret, p_run: runId, p_status: st, p_steps: steps, p_ms: Date.now() - t0 });
      return { status: st, steps, runId };
    }
    if (a.type === 'approve') {
      const title = fill(a.title, data, 160);
      if (ctx.test) { steps.push({ i: n++, type: 'approve', ok: true, skipped: true, note: 'test: would ask you to approve: ' + title }); continue; }
      const { data: waitId, error } = await sb.rpc('najm_flow_approval_add', { p_secret: secret, p_flow: flow.id, p_kind: flow.trigger.type, p_key: ctx.key, p_data: data, p_from: at + 1, p_title: title });
      if (error || !waitId) { steps.push({ i: n++, type: 'approve', ok: false, note: 'could not ask for approval' }); break; }
      steps.push({ i: n++, type: 'approve', ok: true, note: 'waiting for your approval: ' + title });
      const st = steps.every((x) => x.ok) ? 'waiting' : 'partial';
      await sb.rpc('najm_flow_run_end', { p_secret: secret, p_run: runId, p_status: st, p_steps: steps, p_ms: Date.now() - t0 });
      return { status: st, steps, runId };
    }
    if (a.type === 'branch') {
      const yes = matches(a.conditions || [], data);
      steps.push({ i: n++, type: 'branch', ok: true, note: yes ? 'yes path' : 'no path' });
      for (const l of (yes ? a.then : a.else) || []) await runLeaf(l);
    } else await runLeaf(a);
  }
  const status = steps.every((x) => x.ok) ? (ctx.test ? 'test' : 'ok') : steps.some((x) => x.ok) ? 'partial' : 'failed';
  await sb.rpc('najm_flow_run_end', { p_secret: secret, p_run: runId, p_status: status, p_steps: steps, p_ms: Date.now() - t0 });
  return { status, steps, runId };
}

/** Finds the site's enabled flows for this event and runs each (called after the response). */
export async function fireFlows(target: { slug?: string; projectId?: string }, type: TriggerType, data: Record<string, unknown>, opts: { key?: string | null; collection?: string; op?: 'add' | 'update'; total?: number | null; onlyId?: number; test?: boolean } = {}) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return [];
  const { data: t, error } = await sbAnon().rpc('najm_flow_targets', { p_secret: secret, p_slug: target.slug || null, p_project: target.projectId || null, p_kind: type });
  if (error) return []; // before schema v34
  const tg = t as Targets;
  if (!tg?.flows?.length) return [];
  const d = { event: type, ...(opts.total != null ? { total: opts.total } : {}), ...(opts.collection ? { collection: opts.collection } : {}), ...data };
  const out = [];
  for (const raw of tg.flows) {
    if (opts.onlyId && raw.id !== opts.onlyId) continue;
    const c = cleanFlow(raw); // flows are cleaned again here, so a row written around the editor can't widen what a flow does
    if (!c) continue;
    const f: Flow = { ...c, id: raw.id, version: raw.version };
    if (type === 'schedule' && f.trigger.weekday != null && f.trigger.weekday !== Number(data.weekday)) continue;
    if (type === 'record' && (f.trigger.collection !== opts.collection || !(f.trigger.ops || ['add']).includes(opts.op || 'add'))) continue;
    out.push(await runFlow(f, { project: tg.project, ownerEmail: tg.owner_email, ownerPhone: tg.owner_phone, data: d, key: opts.key ? `${opts.key}:v${f.version || 1}` : null, test: opts.test }));
  }
  return out;
}

/** Carries on the automations whose wait is over (called every few minutes by the database's scheduler). */
export async function resumeWaits(): Promise<number> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return 0;
  const sb = sbAnon();
  const { data: due, error } = await sb.rpc('najm_flow_waits_take', { p_secret: secret });
  if (error || !Array.isArray(due)) return 0;
  let n = 0;
  for (const w of due as { id: number; flow_id: number; project_id: string; kind: TriggerType; run_key: string | null; data: Record<string, unknown>; from_index: number; approval?: string | null }[]) {
    try {
      const { data: t } = await sb.rpc('najm_flow_targets', { p_secret: secret, p_slug: null, p_project: w.project_id, p_kind: w.kind });
      const tg = t as Targets;
      const raw = tg?.flows?.find((f) => f.id === w.flow_id); // a flow switched off or deleted while waiting does not carry on
      const c = raw ? cleanFlow(raw) : null;
      if (tg && raw && c) {
        await runFlow({ ...c, id: raw.id, version: raw.version }, { project: tg.project, ownerEmail: tg.owner_email, ownerPhone: tg.owner_phone, data: w.data || {}, key: (w.run_key || 'wait:' + w.id) + ':w' + w.from_index, from: w.from_index, resumed: w.approval ? 'approval' : true });
        n++;
      }
    } catch (e) { console.error('najm flow resume', String((e as Error)?.message || e).slice(0, 200)); }
    await sb.rpc('najm_flow_wait_done', { p_secret: secret, p_id: w.id });
  }
  return n;
}
