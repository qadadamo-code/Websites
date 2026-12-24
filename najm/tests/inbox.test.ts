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
