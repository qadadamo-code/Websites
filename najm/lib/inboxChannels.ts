import { cleanText } from '@/lib/inbox';

// What each outside channel sends us, read into one plain shape. Pure functions: tested without the network.

export type MediaType = 'image' | 'audio' | 'video' | 'file';
/** What the customer attached: `ref` is the channel's own handle for the file (a Telegram file id, a WhatsApp media id, or Meta's link). */
export type Media = { type: MediaType; ref: string };
export type Incoming = { ext: string; name: string; body: string; extId: string; media?: Media };

const TG_FILE = /^[A-Za-z0-9_-]{10,250}$/, WA_MEDIA = /^[0-9]{5,40}$/;
/** Meta's own file servers: the only hosts a Messenger or Instagram attachment may be fetched from. */
export function metaFileUrl(v: unknown): string {
  if (typeof v !== 'string' || v.length > 1500) return '';
  try { const u = new URL(v); return u.protocol === 'https:' && !u.port && !u.username && /(^|\.)(fbcdn\.net|fbsbx\.com|cdninstagram\.com)$/.test(u.hostname) ? u.toString() : ''; } catch { return ''; }
}
export function mediaRefOk(kind: string, m: unknown): m is Media {
  const x = (m && typeof m === 'object' ? m : {}) as Partial<Media>;
  if (!['image', 'audio', 'video', 'file'].includes(String(x.type)) || typeof x.ref !== 'string') return false;
  return kind === 'telegram' ? TG_FILE.test(x.ref) : kind === 'whatsapp' ? WA_MEDIA.test(x.ref) : kind === 'messenger' || kind === 'instagram' ? metaFileUrl(x.ref) === x.ref : false;
}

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
  const fid = (v: unknown) => { const id = (v && typeof v === 'object' ? (v as { file_id?: unknown }).file_id : null); return typeof id === 'string' && TG_FILE.test(id) ? id : ''; };
  const photo = Array.isArray(m.photo) ? fid(m.photo[m.photo.length - 1]) : '';
  const media: Media | undefined = photo ? { type: 'image', ref: photo } : fid(m.voice) ? { type: 'audio', ref: fid(m.voice) } : fid(m.audio) ? { type: 'audio', ref: fid(m.audio) }
    : fid(m.video) ? { type: 'video', ref: fid(m.video) } : fid(m.video_note) ? { type: 'video', ref: fid(m.video_note) } : fid(m.document) ? { type: 'file', ref: fid(m.document) } : undefined;
  return { ext: String(chat.id), name, body, extId: 'm' + m.message_id, ...(media ? { media } : {}) };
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
const MTYPE: Record<string, MediaType> = { image: 'image', sticker: 'image', audio: 'audio', voice: 'audio', video: 'video', document: 'file', file: 'file' };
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
        const mid = String(obj(m[type]).id || ''), mt = MTYPE[type];
        if (body) out.push({ ext: from, name: names.get(from) || '', body, extId: id, ...(mt && WA_MEDIA.test(mid) ? { media: { type: mt, ref: mid } } : {}) });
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
      const url = att ? metaFileUrl(obj(att.payload).url) : '', mt = att ? MTYPE[String(att.type)] : undefined;
      if (body) out.push({ ext: from, name: '', body, extId: id, ...(mt && url ? { media: { type: mt, ref: url } } : {}) });
    }
  }
  return out;
}

// Public comments on the owner's Instagram posts and Facebook Page posts. One thread (the top comment and the replies
// under it) is one conversation, keyed "c:" + the top comment's id, and an answer is posted as a reply under it.
export const COMMENT_EXT = /^c:[A-Za-z0-9_-]{5,80}$/;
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

/** New comments in a YouTube answer (commentThreads.list), oldest first: top comments and the replies under them that
 * were written after `since` by anyone but the channel itself. `at` is when each was written, to remember where we stopped. */
export function ytComments(ownChannelId: string, payload: unknown, since: string): (Incoming & { at: string })[] {
  const out: (Incoming & { at: string })[] = [], from = Date.parse(since) || 0;
  const YID = /^[A-Za-z0-9_-]{5,80}$/;
  const take = (thread: string, c: Record<string, unknown>) => {
    const sn = obj(c.snippet), id = String(c.id || ''), at = String(sn.publishedAt || ''), who = String(obj(sn.authorChannelId).value || '');
    const body = cleanText(sn.textOriginal) || cleanText(sn.textDisplay);
    if (!id || id.length > 200 || !body || !who || who === ownChannelId || !(Date.parse(at) > from)) return;
    out.push({ ext: 'c:' + thread, name: cleanText(sn.authorDisplayName, 120), body, extId: 'c' + id, at });
  };
  for (const t of arr(obj(payload).items)) {
    const thread = String(t.id || '');
    if (!YID.test(thread)) continue;
    take(thread, obj(obj(t.snippet).topLevelComment));
    for (const r of arr(obj(t.replies).comments)) take(thread, r);
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
