import assert from 'node:assert/strict';
import { branchRows, branchTitle } from '../lib/chatBranch';

const msgs = [
  { id: 1, role: 'user', content: 'موقع لمطعم' }, { id: 2, role: 'assistant', content: 'تم.' },
  { id: 3, role: 'user', content: 'غيّر اللون للأحمر' }, { id: 4, role: 'assistant', content: 'تم التغيير.' },
  { role: 'assistant', content: 'ملاحظة محلية لم تُحفظ' }, { id: 5, role: 'system', content: 'x' }, { id: 6, role: 'user', content: 'أضف قسم المنيو' },
];
// the branch holds what was said before the chosen request, in order, without the request itself
assert.deepEqual(branchRows(msgs, 3), [{ role: 'user', content: 'موقع لمطعم' }, { role: 'assistant', content: 'تم.' }]);
// unsaved local notes and unknown roles are not copied
assert.deepEqual(branchRows(msgs, 6).map((m) => m.content), ['موقع لمطعم', 'تم.', 'غيّر اللون للأحمر', 'تم التغيير.']);
// the first message branches into an empty chat; an answer or an unknown id cannot be branched from
assert.deepEqual(branchRows(msgs, 1), []); assert.deepEqual(branchRows(msgs, 2), []); assert.deepEqual(branchRows(msgs, 99), []);
// only the last 200 are copied
const long = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, role: i % 2 ? 'assistant' : 'user', content: 'm' + (i + 1) }));
const r = branchRows(long, 499); assert.equal(r.length, 200); assert.equal(r[199].content, 'm498'); assert.equal(r[0].content, 'm299');
// titles fit the column
assert.equal(branchTitle('  غيّر   اللون ', true), 'فرع: غيّر اللون');
assert.ok(branchTitle('x'.repeat(300), false).length <= 80); assert.match(branchTitle('x'.repeat(300), false), /…$/);
assert.equal(branchTitle('', true), 'فرع: محادثة');
console.log('Chat branch cases passed');

// search across the project's chats
import { likePattern, otherChatHits } from '../lib/chatBranch';
assert.equal(likePattern(' a '), '');
assert.equal(likePattern('خصم 50%'), '%خصم 50\\%%');
assert.equal(likePattern('a_b\\c'), '%a\\_b\\\\c%');
assert.ok(likePattern('x'.repeat(200)).length <= 82);
const cs = [{ id: 'c1', title: 'One' }, { id: 'c2', title: 'Two' }];
assert.deepEqual(otherChatHits([{ chat_id: null }, { chat_id: 'c1' }, { chat_id: 'c2' }, { chat_id: 'c2' }, { chat_id: 'gone' }], 'c1', cs), [{ id: 'c2', title: 'Two', n: 2 }, { id: '', title: '', n: 1 }], 'the open chat and deleted chats are left out');
assert.deepEqual(otherChatHits([{ chat_id: null }], '', cs), []);
console.log('Chat search cases passed');
