// Customer conversations (inbox): pure helpers with no server imports, so they can be tested alone.

export const CHANNEL_KINDS = ['site', 'widget', 'telegram', 'whatsapp', 'messenger', 'instagram', 'email', 'youtube', 'tiktok', 'x'] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];
export const CHANNEL_LABEL: Record<ChannelKind, [string, string]> = {
  site: ['دردشة الموقع', 'Site chat'], widget: ['نافذة الدردشة', 'Chat widget'], telegram: ['تيليجرام', 'Telegram'], whatsapp: ['واتساب', 'WhatsApp'],
  messenger: ['ماسنجر', 'Messenger'], instagram: ['إنستغرام', 'Instagram'], email: ['البريد', 'Email'], youtube: ['يوتيوب', 'YouTube'], tiktok: ['تيك توك', 'TikTok'], x: ['إكس', 'X'],
};

/** A site visitor's own random key: it is the only thing that opens their conversation, so it must be long and plain. */
export const VISITOR_ID = /^[A-Za-z0-9_-]{20,64}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Text as it is stored and sent: trimmed, without control characters, at most `max` characters. */
export function cleanText(v: unknown, max = 4000): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

export type Hours = { on?: boolean; from?: string; to?: string; days?: number[] };
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Working hours as saved by the owner; anything malformed means "always open". */
export function cleanHours(v: unknown): Hours {
  const h = (v && typeof v === 'object' ? v : {}) as Hours;
  const from = typeof h.from === 'string' && HM.test(h.from) ? h.from : '09:00';
  const to = typeof h.to === 'string' && HM.test(h.to) ? h.to : '18:00';
  const days = Array.isArray(h.days) ? [...new Set(h.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [0, 1, 2, 3, 4, 5, 6];
  return { on: h.on === true, from, to, days };
}

/** Is the team at work now? `dow` is 0 (Sunday) to 6, `hm` is HH:MM in the business's time. A range may pass midnight. */
export function teamOpen(hours: unknown, dow: number, hm: string): boolean {
  const h = cleanHours(hours);
  if (!h.on) return true;
  const { from = '09:00', to = '18:00', days = [] } = h;
  if (from === to) return days.includes(dow);
  if (from < to) return days.includes(dow) && hm >= from && hm < to;
  // over midnight: the late part belongs to the day it started on
  if (hm >= from) return days.includes(dow);
  if (hm < to) return days.includes((dow + 6) % 7);
  return false;
}

export type Turn = { by: 'customer' | 'ai' | 'agent' | 'system'; body: string };
/** The stored conversation as model messages: the customer is the user, everyone on the business side the assistant. */
export function toModel(history: Turn[], max = 12): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const t of history.slice(-max)) {
    const body = cleanText(t.body, 1500);
    if (!body || t.by === 'system') continue;
    const role = t.by === 'customer' ? 'user' as const : 'assistant' as const;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += '\n' + body; else out.push({ role, content: body });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

/** "3 د", "2 س", "5 ي": how long ago, short, for the conversation list. */
export function ago(iso: string, now = Date.now(), ar = true): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return ar ? 'الآن' : 'now';
  if (s < 3600) return Math.floor(s / 60) + (ar ? ' د' : 'm');
  if (s < 86400) return Math.floor(s / 3600) + (ar ? ' س' : 'h');
  return Math.floor(s / 86400) + (ar ? ' ي' : 'd');
}

/** Tags as stored: short, unique, at most 8. */
export function cleanTags(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,،\n]/) : [];
  const out: string[] = [];
  for (const x of list) { const tag = cleanText(x, 24).replace(/\s+/g, ' '); if (tag && !out.includes(tag)) out.push(tag); if (out.length >= 8) break; }
  return out;
}

// The service report (najm_inbox_report), as the screen and the CSV file read it.
export type InboxReport = {
  days: number; convs_new: number; convs_active: number; closed: number; open_now: number; waiting_now: number;
  msgs_in: number; msgs_ai: number; msgs_team: number; failed: number; ai_only: number; handoffs: number;
  reply_ai: { n: number; avg: number; median: number }; reply_team: { n: number; avg: number; median: number };
  by_channel: { kind: string; name: string; convs: number }[]; by_agent: { who: string; replies: number; convs: number; avg: number }[];
  by_hour: number[]; by_day: { day: string; in: number; out: number }[];
};
/** A waiting time for people: seconds, then minutes, then hours and minutes. */
export function fmtSecs(s: number, ar = true): string {
  const n = Math.max(0, Math.round(Number(s) || 0));
  if (n < 60) return n + (ar ? ' ث' : 's');
  if (n < 3600) return Math.round(n / 60) + (ar ? ' د' : 'm');
  const h = Math.floor(n / 3600), m = Math.round((n % 3600) / 60);
  return h + (ar ? ' س' : 'h') + (m ? ' ' + m + (ar ? ' د' : 'm') : '');
}
/** Share of the period's conversations that the assistant finished without the team, 0 to 100. */
export const aiShare = (r: Pick<InboxReport, 'ai_only' | 'convs_active'>) => (r.convs_active > 0 ? Math.round((r.ai_only / r.convs_active) * 100) : 0);
/** The hour of the day (Cairo) with the most customer messages, or -1 when there were none. */
export function peakHour(hours: number[]): number { let best = -1, max = 0; (hours || []).forEach((c, h) => { if (c > max) { max = c; best = h; } }); return best; }
const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** Answers that neither the assistant nor a person wrote: the out-of-hours line. All answers minus the two named kinds. */
export const autoReplies = (r: InboxReport) => Math.max(0, (r.by_day || []).reduce((n, d) => n + (Number(d.out) || 0), 0) - r.msgs_ai - r.msgs_team);
/** The report as a CSV file. Cells that a spreadsheet would run as a formula are written as text. */
export function reportCsv(r: InboxReport): string {
  const rows: unknown[][] = [
    ['metric', 'value'], ['days', r.days], ['new conversations', r.convs_new], ['active conversations', r.convs_active], ['closed', r.closed], ['open now', r.open_now], ['waiting for team now', r.waiting_now],
    ['customer messages', r.msgs_in], ['assistant answers', r.msgs_ai], ['team answers', r.msgs_team], ['automatic out-of-hours answers', autoReplies(r)], ['not delivered', r.failed], ['handed to team', r.handoffs], ['finished by assistant alone', r.ai_only],
    ['assistant median reply (s)', r.reply_ai.n ? r.reply_ai.median : 'n/a'], ['assistant replies timed', r.reply_ai.n], ['team median reply (s)', r.reply_team.n ? r.reply_team.median : 'n/a'], ['team average reply (s)', r.reply_team.n ? r.reply_team.avg : 'n/a'], ['team replies timed', r.reply_team.n],
    [], ['channel', 'name', 'conversations'], ...r.by_channel.map((c) => [c.kind, c.name, c.convs]),
    [], ['team member', 'answers', 'conversations', 'average reply (s)'], ...r.by_agent.map((a) => [a.who, a.replies, a.convs, a.avg]),
    [], ['day', 'customer messages', 'answers (assistant + team + automatic)'], ...r.by_day.map((d) => [d.day, d.in, d.out]),
    [], ['hour (Cairo)', 'customer messages'], ...(r.by_hour || []).map((c, h) => [h, c]),
  ];
  return '\uFEFF' + rows.map((x) => x.map(cell).join(',')).join('\r\n');
}

/** A customer's whole message asking to stop receiving campaigns. Only an exact request counts, not a sentence that contains the word. */
export function isOptOut(body: string): boolean {
  const s = String(body || '').trim().toLowerCase().replace(/[.!؟?،,]+$/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ');
  return ['stop', 'unsubscribe', 'الغاء الاشتراك', 'الغاء', 'ايقاف', 'اوقف الرسائل', 'لا ترسلوا لي'].includes(s);
}
export type Campaign = { id: string; name: string; body: string; tag: string; status: 'scheduled' | 'sending' | 'done' | 'canceled'; scheduled_at: string; finished_at: string | null; created_at: string;
  channel_id: string; kind: ChannelKind; channel: string; template: string | null; total: number; sent: number; failed: number; pending: number; replied: number };
/** Channels a campaign can go out on: the ones that let a business write first to people who wrote to it. */
export const CAMPAIGN_KINDS: readonly ChannelKind[] = ['telegram', 'whatsapp', 'messenger', 'instagram'];
