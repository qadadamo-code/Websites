import assert from 'node:assert/strict';
import { VISITOR_ID, cleanText, cleanHours, teamOpen, toModel, ago, cleanTags } from '../lib/inbox';

assert.ok(VISITOR_ID.test('a'.repeat(24)));
assert.ok(!VISITOR_ID.test('short'));
assert.ok(!VISITOR_ID.test('a'.repeat(24) + ' x'));
assert.ok(!VISITOR_ID.test("a'; drop table x; --".padEnd(24, 'a')));

assert.equal(cleanText('  hi\u0000 there \u0007 '), 'hi there');
assert.equal(cleanText(5), '');
assert.equal(cleanText('x'.repeat(50), 10).length, 10);
assert.equal(cleanText('سطر\nثانٍ'), 'سطر\nثانٍ');

assert.deepEqual(cleanHours(null), { on: false, from: '09:00', to: '18:00', days: [0, 1, 2, 3, 4, 5, 6] });
assert.deepEqual(cleanHours({ on: true, from: '25:00', to: '17:30', days: [1, 1, 9, 3] }), { on: true, from: '09:00', to: '17:30', days: [1, 3] });

assert.equal(teamOpen({}, 2, '03:00'), true, 'no hours set means always open');
const day = { on: true, from: '09:00', to: '18:00', days: [0, 1, 2, 3, 4] };
assert.equal(teamOpen(day, 1, '09:00'), true);
assert.equal(teamOpen(day, 1, '17:59'), true);
assert.equal(teamOpen(day, 1, '18:00'), false);
assert.equal(teamOpen(day, 5, '10:00'), false, 'day off');
const night = { on: true, from: '20:00', to: '02:00', days: [4] };
assert.equal(teamOpen(night, 4, '21:00'), true);
assert.equal(teamOpen(night, 5, '01:30'), true, 'after midnight still belongs to Thursday');
assert.equal(teamOpen(night, 4, '01:30'), false);
assert.equal(teamOpen(night, 5, '21:00'), false);

assert.deepEqual(toModel([{ by: 'ai', body: 'أهلاً' }, { by: 'customer', body: 'السعر؟' }, { by: 'customer', body: 'للحجم الكبير' }, { by: 'agent', body: '120' }, { by: 'system', body: 'x' }]),
  [{ role: 'user', content: 'السعر؟\nللحجم الكبير' }, { role: 'assistant', content: '120' }]);
assert.deepEqual(toModel([]), []);
assert.equal(toModel(Array.from({ length: 40 }, (_, i) => ({ by: i % 2 ? 'ai' as const : 'customer' as const, body: 'm' + i }))).length, 12);

const now = Date.parse('2026-12-24T10:00:00Z');
assert.equal(ago('2026-12-24T09:59:40Z', now), 'الآن');
assert.equal(ago('2026-12-24T09:30:00Z', now), '30 د');
assert.equal(ago('2026-12-24T07:00:00Z', now, false), '3h');
assert.equal(ago('2026-12-21T10:00:00Z', now), '3 ي');

assert.deepEqual(cleanTags('vip، شكوى, vip,  '), ['vip', 'شكوى']);
assert.equal(cleanTags(Array.from({ length: 20 }, (_, i) => 't' + i)).length, 8);
assert.deepEqual(cleanTags(7), []);

console.log('Inbox cases passed');

// Telegram updates
import { tgMessage } from '../lib/inboxChannels';
const tg = (m: Record<string, unknown>) => ({ update_id: 1, message: { message_id: 7, chat: { id: 555, type: 'private' }, from: { first_name: 'منى', last_name: 'علي' }, ...m } });
assert.deepEqual(tgMessage(tg({ text: ' السعر؟ ' })), { ext: '555', name: 'منى علي', body: 'السعر؟', extId: 'm7' });
assert.equal(tgMessage(tg({ text: '/start' }))?.body, 'مرحباً');
assert.equal(tgMessage(tg({ photo: [{}], caption: 'هذا المنتج' }))?.body, '[صورة] هذا المنتج');
assert.equal(tgMessage(tg({ voice: {} }))?.body, '[رسالة صوتية]');
assert.equal(tgMessage(tg({ text: 'x', chat: { id: -100, type: 'group' } })), null, 'groups are ignored');
assert.equal(tgMessage(tg({ text: 'x', from: { is_bot: true } })), null, 'bots are ignored');
assert.equal(tgMessage({ edited_message: { text: 'x' } }), null);
assert.equal(tgMessage(tg({})), null, 'nothing to read');
assert.equal(tgMessage(null), null);
assert.equal(tgMessage(tg({ text: 'x', from: { username: 'mona' } }))?.name, '@mona');
console.log('Inbox channel cases passed');

// Meta notifications
import { metaMessages } from '../lib/inboxChannels';
import { metaSigOk, appProof } from '../lib/metaSig';
import { createHmac } from 'crypto';
const wa = { object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: { metadata: { phone_number_id: '111222333' }, contacts: [{ wa_id: '201000000001', profile: { name: 'سارة' } }],
  messages: [{ from: '201000000001', id: 'wamid.A', type: 'text', text: { body: 'مرحبا' } }, { from: '201000000001', id: 'wamid.B', type: 'image', image: { caption: 'هذا' } }, { from: '201000000001', id: 'wamid.C', type: 'reaction', reaction: { emoji: 'x' } },
    { from: '201000000001', id: 'wamid.D', type: 'interactive', interactive: { button_reply: { title: 'نعم' } } }], statuses: [{ id: 'x', status: 'read' }] } }] }] };
assert.deepEqual(metaMessages('whatsapp', '111222333', wa), [
  { ext: '201000000001', name: 'سارة', body: 'مرحبا', extId: 'wamid.A' }, { ext: '201000000001', name: 'سارة', body: '[صورة] هذا', extId: 'wamid.B' }, { ext: '201000000001', name: 'سارة', body: 'نعم', extId: 'wamid.D' }]);
assert.deepEqual(metaMessages('whatsapp', '999999999', wa), [], 'another number is not ours');
assert.deepEqual(metaMessages('messenger', '111222333', wa), [], 'wrong object');
const pg = (object: string) => ({ object, entry: [{ id: '55555', messaging: [
  { sender: { id: '777777' }, recipient: { id: '55555' }, message: { mid: 'm1', text: 'السعر؟' } },
  { sender: { id: '55555' }, recipient: { id: '777777' }, message: { mid: 'm2', text: 'ردنا', is_echo: true } },
  { sender: { id: '777777' }, recipient: { id: '55555' }, message: { mid: 'm3', attachments: [{ type: 'image', payload: { url: 'https://x' } }] } },
  { sender: { id: '777777' }, recipient: { id: '55555' }, read: { watermark: 1 } }] }, { id: '66666', messaging: [{ sender: { id: '888888' }, message: { mid: 'm9', text: 'x' } }] }] });
assert.deepEqual(metaMessages('messenger', '55555', pg('page')), [{ ext: '777777', name: '', body: 'السعر؟', extId: 'm1' }, { ext: '777777', name: '', body: '[صورة]', extId: 'm3' }]);
assert.equal(metaMessages('instagram', '55555', pg('instagram')).length, 2);
assert.deepEqual(metaMessages('instagram', '55555', pg('page')), []);
assert.deepEqual(metaMessages('messenger', '55555', null), []);
const raw = JSON.stringify(wa), sig = 'sha256=' + createHmac('sha256', 'a'.repeat(32)).update(raw).digest('hex');
assert.equal(metaSigOk(raw, sig, 'a'.repeat(32)), true);
assert.equal(metaSigOk(raw + ' ', sig, 'a'.repeat(32)), false, 'a changed body fails');
assert.equal(metaSigOk(raw, sig, 'b'.repeat(32)), false, 'another app secret fails');
assert.equal(metaSigOk(raw, null, 'a'.repeat(32)), false);
assert.equal(metaSigOk(raw, sig, ''), false, 'no secret, no trust');
assert.equal(appProof('tok', 'sec').length, 64);
console.log('Inbox Meta cases passed');

// Service report helpers
import { fmtSecs, aiShare, peakHour, reportCsv, type InboxReport } from '../lib/inbox';
assert.equal(fmtSecs(42, false), '42s'); assert.equal(fmtSecs(150, false), '3m'); assert.equal(fmtSecs(3600 + 1500, false), '1h 25m'); assert.equal(fmtSecs(-5, false), '0s');
assert.equal(aiShare({ ai_only: 3, convs_active: 4 }), 75); assert.equal(aiShare({ ai_only: 0, convs_active: 0 }), 0);
assert.equal(peakHour([0, 2, 9, 9]), 2); assert.equal(peakHour(new Array(24).fill(0)), -1);
const rep: InboxReport = { days: 7, convs_new: 2, convs_active: 2, closed: 1, open_now: 1, waiting_now: 0, msgs_in: 5, msgs_ai: 3, msgs_team: 1, failed: 0, ai_only: 1, handoffs: 1,
  reply_ai: { n: 3, avg: 2, median: 1 }, reply_team: { n: 1, avg: 90, median: 90 }, by_channel: [{ kind: 'telegram', name: '=cmd()', convs: 2 }], by_agent: [{ who: 'a@b.c', replies: 1, convs: 1, avg: 90 }],
  by_hour: new Array(24).fill(0), by_day: [{ day: '2026-12-24', in: 5, out: 4 }] };
const csv = reportCsv(rep);
assert.ok(csv.startsWith('\uFEFFmetric,value'));
assert.ok(csv.includes("telegram,'=cmd(),2"), 'formula cells are written as text');
assert.ok(csv.includes('a@b.c,1,1,90') && csv.includes('2026-12-24,5,4'));
console.log('Inbox report cases passed');

import { isOptOut } from '../lib/inbox';
assert.equal(isOptOut(' STOP. '), true); assert.equal(isOptOut('إلغاء الاشتراك'), true); assert.equal(isOptOut('أوقف الرسائل'), true);
assert.equal(isOptOut('please do not stop the offer'), false); assert.equal(isOptOut('أريد إلغاء الطلب'), false); assert.equal(isOptOut(''), false);
console.log('Inbox campaign cases passed');

// public comments
import { metaComments, isComment } from '../lib/inboxChannels';
const igc = { object: 'instagram', entry: [{ id: '55555', changes: [
  { field: 'comments', value: { id: '17900000001', text: 'بكام؟', from: { id: '777777', username: 'mona' }, media: { id: '1' } } },
  { field: 'comments', value: { id: '17900000002', parent_id: '17900000001', text: 'ومتى التوصيل', from: { id: '777777', username: 'mona' } } },
  { field: 'comments', value: { id: '17900000003', parent_id: '17900000001', text: 'ردنا', from: { id: '55555', username: 'shop' } } },
  { field: 'mentions', value: { id: '17900000004', text: 'x', from: { id: '888888' } } },
  { field: 'comments', value: { id: 'abc<script>', text: 'x', from: { id: '888888' } } }] }] };
assert.deepEqual(metaComments('instagram', '55555', igc), [
  { ext: 'c:17900000001', name: '@mona', body: 'بكام؟', extId: 'c17900000001' }, { ext: 'c:17900000001', name: '@mona', body: 'ومتى التوصيل', extId: 'c17900000002' }]);
assert.deepEqual(metaComments('instagram', '66666', igc), [], 'another account is not ours');
assert.deepEqual(metaComments('whatsapp', '55555', igc), []);
const fbc = { object: 'page', entry: [{ id: '55555', changes: [
  { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: '10_20', post_id: '55555_10', parent_id: '55555_10', message: 'السعر؟', from: { id: '777777', name: 'منى' } } },
  { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: '10_30', post_id: '55555_10', parent_id: '10_20', message: 'شكراً', from: { id: '777777', name: 'منى' } } },
  { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: '10_40', post_id: '55555_10', parent_id: '10_20', message: 'ردنا', from: { id: '55555', name: 'Shop' } } },
  { field: 'feed', value: { item: 'comment', verb: 'remove', comment_id: '10_50', post_id: '55555_10', from: { id: '777777' } } },
  { field: 'feed', value: { item: 'reaction', verb: 'add', post_id: '55555_10', from: { id: '777777' } } },
  { field: 'feed', value: { item: 'status', verb: 'add', post_id: '55555_11', message: 'منشور', from: { id: '999999' } } }] }] };
assert.deepEqual(metaComments('messenger', '55555', fbc), [
  { ext: 'c:10_20', name: 'منى', body: 'السعر؟', extId: 'c10_20' }, { ext: 'c:10_20', name: 'منى', body: 'شكراً', extId: 'c10_30' }]);
assert.deepEqual(metaComments('instagram', '55555', fbc), []);
assert.equal(isComment('c:10_20'), true);
assert.equal(isComment('777777'), false);
assert.equal(isComment('c:../me'), false, 'only digits and underscores reach the Graph path');
assert.deepEqual(metaMessages('messenger', '55555', fbc), [], 'comments are not private messages');
console.log('Inbox comment cases passed');

// attachments
import { mediaRefOk, metaFileUrl } from '../lib/inboxChannels';
assert.deepEqual(tgMessage(tg({ photo: [{ file_id: 'AgACAgIAAxkBAAIsmall' }, { file_id: 'AgACAgIAAxkBAAIlarge' }], caption: 'هذا' }))?.media, { type: 'image', ref: 'AgACAgIAAxkBAAIlarge' });
assert.deepEqual(tgMessage(tg({ voice: { file_id: 'AwACAgIAAxkBAAIvoice' } }))?.media, { type: 'audio', ref: 'AwACAgIAAxkBAAIvoice' });
assert.equal(tgMessage(tg({ text: 'x' }))?.media, undefined);
assert.equal(tgMessage(tg({ photo: [{ file_id: '../../etc' }] }))?.media, undefined, 'an odd file id is dropped');
const waM = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: '111222333' }, messages: [{ from: '201000000001', id: 'wamid.M', type: 'audio', audio: { id: '998877665544' } }] } }] }] };
assert.deepEqual(metaMessages('whatsapp', '111222333', waM)[0].media, { type: 'audio', ref: '998877665544' });
const pgM = { object: 'page', entry: [{ id: '55555', messaging: [{ sender: { id: '777777' }, message: { mid: 'mm', attachments: [{ type: 'image', payload: { url: 'https://scontent.xx.fbcdn.net/v/a.jpg?x=1' } }] } },
  { sender: { id: '777777' }, message: { mid: 'mn', attachments: [{ type: 'image', payload: { url: 'https://evil.example/a.jpg' } }] } }] }] };
const pm = metaMessages('messenger', '55555', pgM);
assert.deepEqual(pm[0].media, { type: 'image', ref: 'https://scontent.xx.fbcdn.net/v/a.jpg?x=1' });
assert.equal(pm[1].media, undefined, 'a link outside Meta is never fetched');
assert.equal(metaFileUrl('http://scontent.xx.fbcdn.net/a.jpg'), '');
assert.equal(metaFileUrl('https://fbcdn.net.evil.example/a.jpg'), '');
assert.equal(metaFileUrl('https://lookaside.fbsbx.com/x'), 'https://lookaside.fbsbx.com/x');
assert.equal(mediaRefOk('telegram', { type: 'image', ref: 'AgACAgIAAxkBAAIlarge' }), true);
assert.equal(mediaRefOk('telegram', { type: 'image', ref: 'https://x.fbcdn.net/a' }), false);
assert.equal(mediaRefOk('whatsapp', { type: 'audio', ref: '998877665544' }), true);
assert.equal(mediaRefOk('messenger', { type: 'exe', ref: 'https://x.fbcdn.net/a' }), false);
assert.equal(mediaRefOk('site', { type: 'image', ref: '998877665544' }), false);
console.log('Inbox attachment cases passed');

// YouTube comments
import { ytComments } from '../lib/inboxChannels';
const yt = { items: [
  { id: 'UgzNEWthread_AaABAg', snippet: { topLevelComment: { id: 'UgzNEWthread_AaABAg', snippet: { textOriginal: 'بكام الدورة؟', authorDisplayName: 'منى', authorChannelId: { value: 'UCviewer0000000000000001' }, publishedAt: '2026-12-24T12:10:00Z' } } },
    replies: { comments: [{ id: 'UgzNEWthread_AaABAg.r1', snippet: { parentId: 'UgzNEWthread_AaABAg', textOriginal: 'ردنا', authorChannelId: { value: 'UCowner00000000000000001' }, publishedAt: '2026-12-24T12:11:00Z' } },
      { id: 'UgzNEWthread_AaABAg.r2', snippet: { parentId: 'UgzNEWthread_AaABAg', textOriginal: 'شكراً', authorDisplayName: 'منى', authorChannelId: { value: 'UCviewer0000000000000001' }, publishedAt: '2026-12-24T12:12:00Z' } }] } },
  { id: 'UgzOLDthread_AaABAg', snippet: { topLevelComment: { id: 'UgzOLDthread_AaABAg', snippet: { textOriginal: 'قديم', authorChannelId: { value: 'UCviewer0000000000000002' }, publishedAt: '2026-12-20T10:00:00Z' } } },
    replies: { comments: [{ id: 'UgzOLDthread_AaABAg.r9', snippet: { textOriginal: 'رد جديد على قديم', authorDisplayName: 'علي', authorChannelId: { value: 'UCviewer0000000000000003' }, publishedAt: '2026-12-24T12:05:00Z' } }] } },
  { id: 'bad/../id', snippet: { topLevelComment: { id: 'x', snippet: { textOriginal: 'x', authorChannelId: { value: 'UCv' }, publishedAt: '2026-12-24T12:30:00Z' } } } }] };
assert.deepEqual(ytComments('UCowner00000000000000001', yt, '2026-12-24T12:00:00Z').map((m) => [m.ext, m.body, m.extId]), [
  ['c:UgzOLDthread_AaABAg', 'رد جديد على قديم', 'cUgzOLDthread_AaABAg.r9'], ['c:UgzNEWthread_AaABAg', 'بكام الدورة؟', 'cUgzNEWthread_AaABAg'], ['c:UgzNEWthread_AaABAg', 'شكراً', 'cUgzNEWthread_AaABAg.r2']]);
assert.equal(ytComments('UCowner00000000000000001', yt, '2026-12-24T12:11:30Z').length, 1, 'only what came after the last read');
assert.deepEqual(ytComments('UCowner00000000000000001', null, ''), []);
assert.equal(isComment('c:UgzNEWthread_AaABAg'), true);
assert.equal(isComment('c:a/b'), false);
console.log('Inbox YouTube cases passed');

// TikTok notifications
import { tiktokMessage, tiktokSigOk } from '../lib/inboxTiktok';
const ttBody = JSON.stringify({ event: 'im_receive_msg', user_openid: 'biz_open_id_001', content: JSON.stringify({ message_id: 'msg-1', conversation_id: 'conv-abc123', type: 'text', text: { body: 'السعر؟' }, from_user: { id: 'cust-9', role: 'personal_account', display_name: 'منى' } }) });
assert.deepEqual(tiktokMessage(JSON.parse(ttBody)), { account: 'biz_open_id_001', msg: { ext: 'conv-abc123', name: 'منى', body: 'السعر؟', extId: 'msg-1' } });
assert.equal(tiktokMessage({ event: 'im_send_msg', user_openid: 'biz_open_id_001', content: '{}' }), null, 'our own answers are not customer messages');
assert.equal(tiktokMessage({ event: 'im_receive_msg', user_openid: 'biz_open_id_001', content: JSON.stringify({ message_id: 'm', conversation_id: 'conv-abc123', type: 'text', text: { body: 'x' }, from_user: { id: 'biz_open_id_001', role: 'business_account' } }) }), null);
assert.equal(tiktokMessage({ event: 'im_receive_msg', user_openid: 'biz_open_id_001', content: 'not json' }), null);
assert.equal(tiktokMessage({ event: 'im_receive_msg', user_openid: 'biz_open_id_001', content: JSON.stringify({ message_id: 'm2', conversation_id: 'conv-abc123', type: 'image', from_user: { id: 'cust-9' } }) })?.msg.body, '[صورة]');
assert.equal(tiktokMessage({ event: 'im_receive_msg', user_openid: 'biz_open_id_001', content: JSON.stringify({ message_id: 'm3', conversation_id: 'c:17900000001', type: 'text', text: { body: 'x' } }) }), null, 'never mistaken for a comment thread');
const ttSig = (t: number, body: string, key: string) => `t=${t},s=${createHmac('sha256', key).update(`${t}.${body}`).digest('hex')}`;
assert.equal(tiktokSigOk(ttBody, ttSig(1798000000, ttBody, 'appsecret'), 'appsecret', 1798000100), true);
assert.equal(tiktokSigOk(ttBody, ttSig(1798000000, ttBody, 'appsecret'), 'appsecret', 1798000400), false, 'older than five minutes');
assert.equal(tiktokSigOk(ttBody + ' ', ttSig(1798000000, ttBody, 'appsecret'), 'appsecret', 1798000100), false);
assert.equal(tiktokSigOk(ttBody, ttSig(1798000000, ttBody, 'other'), 'appsecret', 1798000100), false);
assert.equal(tiktokSigOk(ttBody, null, 'appsecret'), false);
assert.equal(tiktokSigOk(ttBody, ttSig(1798000000, ttBody, ''), '', 1798000100), false, 'no secret, no trust');
console.log('Inbox TikTok cases passed');

// X: mentions and one-to-one private messages
import { xCursorNow, xDmList, xMentionList } from '../lib/inboxX';
const xm = xMentionList('100', { data: [{ id: '19000905', author_id: '7', text: '@shop متى التوصيل؟' }, { id: '19000903', author_id: '100', text: 'own post' }, { id: '19000901', author_id: '8', text: 'old' }, { id: '19000904', author_id: '8', text: 'ثاني' }], includes: { users: [{ id: '7', name: 'سارة' }, { id: '8', username: 'ali' }] } }, '19000902');
assert.deepEqual(xm.items.map(i => [i.ext, i.name, i.extId]), [['c:x19000904', 'ali', 'xp19000904'], ['c:x19000905', 'سارة', 'xp19000905']]);
assert.equal(xm.cursor, '19000905');
assert.equal(isComment(xm.items[0].ext), true, 'a mention is answered in public, never by a campaign');
const xd = xDmList('100', { data: [{ id: '50', sender_id: '7', dm_conversation_id: '7-100', text: 'مرحبا' }, { id: '51', sender_id: '100', dm_conversation_id: '7-100', text: 'ours' }, { id: '52', sender_id: '9', dm_conversation_id: 'group123', text: 'group' }, { id: '40', sender_id: '7', dm_conversation_id: '7-100', text: 'seen' }, { id: '53', sender_id: '9', dm_conversation_id: '9-555', text: 'not ours' }] }, '45');
assert.deepEqual(xd.items.map(i => [i.ext, i.body, i.extId]), [['7', 'مرحبا', 'xd50']]);
assert.equal(xd.cursor, '53', 'the mark passes skipped items so they are not read again');
assert.deepEqual(xDmList('100', null, '45'), { items: [], cursor: '45' });
assert.equal(xCursorNow(1288834974657 + 1000), String(1000n << 22n));

// X: nothing is lost when one poll cannot take everything (20 mentions + 10 private messages, room for 25)
import { xDrain, type Found } from '../lib/inboxX';
const mk = (from: number, n: number, tag: string): Found => ({ cursor: String(from + n + 5), items: Array.from({ length: n }, (_, i) => ({ ext: 'u', name: '', body: 'b', extId: tag + (from + i) })) });
(async () => {
  const seen: string[] = [], take = async (m: { extId: string }) => { seen.push(m.extId); return true; };
  const a = await xDrain(mk(1000, 20, 'xp'), '900', 25, take), b = await xDrain(mk(2000, 10, 'xd'), '1900', 25 - a.taken, take);
  assert.deepEqual([a.taken, a.mark, b.taken, b.mark], [20, '1025', 5, '2004'], 'the second mark stops at the last written message');
  // the next poll reads what is ahead of the mark again and takes the other five
  const rest = mk(2000, 10, 'xd'); rest.items = rest.items.filter(i => BigInt(i.extId.slice(2)) > BigInt(b.mark));
  const c = await xDrain(rest, b.mark, 25, take);
  assert.deepEqual([c.taken, c.mark, new Set(seen).size], [5, '2015', 30], 'all thirty were taken once');
  // the database refuses the third message: the mark stays on the second, nothing after it is passed on
  let n = 0; const d = await xDrain(mk(3000, 6, 'xp'), '2900', 25, async () => ++n !== 3);
  assert.deepEqual([d.taken, d.mark, n], [2, '3001', 3]);
  const e = await xDrain(mk(3000, 6, 'xp'), '2900', 25, async () => { throw new Error('db'); });
  assert.deepEqual(e, { mark: '2900', taken: 0 }, 'a thrown error moves nothing');
  const f = await xDrain(mk(3000, 6, 'xp'), '2900', 25, take, () => true);
  assert.deepEqual(f, { mark: '2900', taken: 0 }, 'out of time moves nothing');
  assert.deepEqual(await xDrain({ items: [], cursor: '77' }, '70', 25, take), { mark: '77', taken: 0 }, 'only skipped items: the mark passes them');
  console.log('Inbox X cases passed');
})().catch((e) => { console.error(e); process.exit(1); });
