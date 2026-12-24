import { cleanText } from '@/lib/inbox';

// What each outside channel sends us, read into one plain shape. Pure functions: tested without the network.

export type Incoming = { ext: string; name: string; body: string; extId: string };

/** A Telegram update: only a person's private message to the bot counts. Groups, channels, edits and other bots are ignored. */
export function tgMessage(u: unknown): Incoming | null {
  const m = (u && typeof u === 'object' ? (u as { message?: Record<string, unknown> }).message : null) as Record<string, unknown> | null | undefined;
  if (!m || typeof m !== 'object') return null;
  const chat = m.chat as { id?: unknown; type?: unknown } | undefined, from = m.from as { is_bot?: unknown; first_name?: unknown; last_name?: unknown; username?: unknown } | undefined;
  if (!chat || chat.type !== 'private' || typeof chat.id !== 'number' || !Number.isSafeInteger(chat.id) || from?.is_bot === true) return null;
  if (typeof m.message_id !== 'number') return null;
  let body = cleanText(m.text) || cleanText(m.caption);
  const kind = m.photo ? ['صورة', 'photo'] : m.voice || m.audio ? ['رسالة صوتية', 'voice'] : m.video || m.video_note ? ['فيديو', 'video'] : m.document ? ['ملف', 'file'] : m.sticker ? ['ملصق', 'sticker'] : m.location ? ['موقع', 'location'] : m.contact ? ['جهة اتصال', 'contact'] : null;
  if (kind) body = `[${kind[0]}]` + (body ? ' ' + body : '');
  if (body === '/start' || body.startsWith('/start ')) body = 'مرحباً';
  if (!body) return null;
  const name = cleanText([from?.first_name, from?.last_name].filter((x) => typeof x === 'string').join(' '), 120) || (typeof from?.username === 'string' ? '@' + cleanText(from.username, 60) : '');
  return { ext: String(chat.id), name, body, extId: 'm' + m.message_id };
}
