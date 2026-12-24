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

// Meta channels (WhatsApp Cloud API, Messenger, Instagram messaging). The owner connects their own Meta app, so the
// app secret that signs each notification is theirs, and the notification must name the account they connected.
export const META_GRAPH = 'https://graph.facebook.com/v24.0';
export type MetaKind = 'whatsapp' | 'messenger' | 'instagram';
export const META_KINDS: readonly MetaKind[] = ['whatsapp', 'messenger', 'instagram'];

const MEDIA: Record<string, [string, string]> = {
  image: ['صورة', 'photo'], audio: ['رسالة صوتية', 'voice'], voice: ['رسالة صوتية', 'voice'], video: ['فيديو', 'video'], document: ['ملف', 'file'], file: ['ملف', 'file'],
  sticker: ['ملصق', 'sticker'], location: ['موقع', 'location'], contacts: ['جهة اتصال', 'contact'], share: ['منشور', 'post'], story_mention: ['إشارة في قصة', 'story mention'],
};
const tag = (type: unknown, text: string) => { const m = MEDIA[String(type)]; return m ? `[${m[0]}]` + (text ? ' ' + text : '') : text; };
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[] : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const ID = /^[0-9]{5,25}$/;

/** The customer messages inside one Meta notification that belong to the connected account. Echoes of our own answers,
 * delivery receipts, reactions and other accounts' messages are left out. */
export function metaMessages(kind: MetaKind, externalId: string, payload: unknown): Incoming[] {
  const p = obj(payload), out: Incoming[] = [];
  if (kind === 'whatsapp') {
    if (p.object !== 'whatsapp_business_account') return out;
    for (const e of arr(p.entry)) for (const c of arr(e.changes)) {
      const v = obj(c.value);
      if (c.field !== 'messages' || String(obj(v.metadata).phone_number_id || '') !== externalId) continue;
      const names = new Map(arr(v.contacts).map((x) => [String(x.wa_id || ''), cleanText(obj(x.profile).name, 120)]));
      for (const m of arr(v.messages)) {
        const from = String(m.from || ''), id = String(m.id || ''), type = String(m.type || '');
        if (!ID.test(from) || !id || id.length > 200) continue;
        let body = '';
        if (type === 'text') body = cleanText(obj(m.text).body);
        else if (type === 'button') body = cleanText(obj(m.button).text);
        else if (type === 'interactive') { const i = obj(m.interactive); body = cleanText(obj(i.button_reply).title) || cleanText(obj(i.list_reply).title); }
        else body = tag(type, cleanText(obj(m[type]).caption));
        if (body) out.push({ ext: from, name: names.get(from) || '', body, extId: id });
      }
    }
    return out;
  }
  if (p.object !== (kind === 'messenger' ? 'page' : 'instagram')) return out;
  for (const e of arr(p.entry)) {
    if (String(e.id || '') !== externalId) continue;
    for (const ev of arr(e.messaging)) {
      const m = obj(ev.message), from = String(obj(ev.sender).id || ''), id = String(m.mid || '');
      if (!ev.message || m.is_echo === true || m.is_deleted === true || !ID.test(from) || from === externalId || !id || id.length > 300) continue;
      const att = arr(m.attachments)[0];
      const body = att ? tag(att.type, cleanText(m.text)) : cleanText(m.text);
      if (body) out.push({ ext: from, name: '', body, extId: id });
    }
  }
  return out;
}

// Public comments on the owner's Instagram posts and Facebook Page posts. One thread (the top comment and the replies
// under it) is one conversation, keyed "c:" + the top comment's id, and an answer is posted as a reply under it.
export const COMMENT_EXT = /^c:[0-9_]{5,80}$/;
export const isComment = (ext: string) => COMMENT_EXT.test(ext);
const CID = /^[0-9_]{5,80}$/;

/** The customers' comments inside one Meta notification for the connected account. The account's own comments and
 * replies, edits, removals, likes and posts are left out. */
export function metaComments(kind: MetaKind, externalId: string, payload: unknown): Incoming[] {
  const p = obj(payload), out: Incoming[] = [];
  if (kind === 'whatsapp' || p.object !== (kind === 'messenger' ? 'page' : 'instagram')) return out;
  for (const e of arr(p.entry)) {
    if (String(e.id || '') !== externalId) continue;
    for (const c of arr(e.changes)) {
      const v = obj(c.value), from = obj(v.from), who = String(from.id || '');
      if (!who || who === externalId) continue;
      if (kind === 'instagram') {
        const id = String(v.id || ''), parent = String(v.parent_id || ''), body = cleanText(v.text);
        if (c.field !== 'comments' || !CID.test(id) || (parent && !CID.test(parent)) || !body) continue;
        out.push({ ext: 'c:' + (parent || id), name: typeof from.username === 'string' ? '@' + cleanText(from.username, 60) : '', body, extId: 'c' + id });
      } else {
        const id = String(v.comment_id || ''), parent = String(v.parent_id || ''), post = String(v.post_id || ''), body = cleanText(v.message);
        if (c.field !== 'feed' || v.item !== 'comment' || v.verb !== 'add' || !CID.test(id) || !body) continue;
        const top = parent && parent !== post && CID.test(parent) ? parent : id;
        out.push({ ext: 'c:' + top, name: cleanText(from.name, 120), body, extId: 'c' + id });
      }
    }
  }
  return out;
}
