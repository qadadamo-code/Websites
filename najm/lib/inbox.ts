// Customer conversations (inbox): pure helpers with no server imports, so they can be tested alone.

export const CHANNEL_KINDS = ['site', 'widget', 'telegram', 'whatsapp', 'messenger', 'instagram', 'email'] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];
export const CHANNEL_LABEL: Record<ChannelKind, [string, string]> = {
  site: ['دردشة الموقع', 'Site chat'], widget: ['نافذة الدردشة', 'Chat widget'], telegram: ['تيليجرام', 'Telegram'], whatsapp: ['واتساب', 'WhatsApp'],
  messenger: ['ماسنجر', 'Messenger'], instagram: ['إنستغرام', 'Instagram'], email: ['البريد', 'Email'],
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
