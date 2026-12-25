import assert from 'node:assert/strict';
import { xMentions, xDms, xMentionList, xDrain, xPollStream, xMentionScan, xDmScan, xDmList } from '../lib/inboxX';

const fetchOrig = globalThis.fetch;
const test = async () => {
  let calls = 0;
  const mock = (stop: number, mode: 'end' | 'fail' | 'continue' | 'empty' | 'repeat') => {
    calls = 0;
    globalThis.fetch = async (input) => {
      const u = new URL(String(input));
      assert.equal(u.hostname, 'api.x.com');
      assert.match(u.pathname, /(?:\/mentions|\/dm_events)$/);
      calls++;
      if (mode === 'fail' && calls === stop) return new Response('{}', { status: 503 });
      const page = Array.from({ length: 100 }, (_, i) => ({ id: String(2000 - (calls-1)*100 - i), author_id: '92', sender_id: '92', dm_conversation_id: '92-1', text: 'test' }));
      return Response.json({ data: mode === 'empty' && calls === 1 ? [] : page, meta: { next_token: mode === 'end' && calls === stop ? undefined : mode === 'repeat' ? 'same' : String(calls) }, includes: { users: [{ id: '92', name: 'QA' }] } });
    };
  };
  mock(3, 'end');
  const complete = await xMentions('test-access', '1', '0');
  assert.ok(complete && Array.isArray(complete.data));
  assert.equal(complete.data.length, 300);
  const found = xMentionList('1', complete, '0');
  const delivered: string[] = [];
  const first = await xDrain(found, '0', 25, async (m) => { delivered.push(m.extId); return true; });
  assert.equal(first.taken, 25);
  assert.equal(first.mark, '1725');
  assert.deepEqual(delivered.slice(0, 2), ['xp1701', 'xp1702']);
  mock(2, 'fail');
  assert.equal(await xMentions('test-access', '1', '0'), null, 'provider failure must never yield a usable partial listing');
  mock(50, 'continue');
  assert.equal(await xMentions('test-access', '1', '0'), null, 'a capped scan must not advance past older unseen mentions');
  assert.equal(calls, 8);
  mock(50, 'continue');
  assert.equal(await xDms('test-access', '0'), null, 'a capped DM scan must not advance past older unseen messages');
  assert.equal(calls, 8);
  mock(50, 'continue');
  const boundary = await xDms('test-access', '1850');
  assert.ok(boundary, 'DM scan is complete once the old cursor boundary is reached');
  assert.equal(calls, 2);
  mock(50, 'empty');
  assert.equal(await xMentions('test-access', '1', '0'), null, 'an empty page with a continuation is not proof of completeness');
  mock(50, 'repeat');
  assert.equal(await xMentions('test-access', '1', '0'), null, 'a repeated pagination token is not proof of completeness');
  assert.equal(calls, 2);

  // Backlog greater than eight pages is scanned across polls without advancing past unseen older events.
  // Persist the continuation alongside the unchanged cursor, then drain from the oldest end. The fake provider
  // mimics an opaque next token; there are no external calls, credentials, or outgoing replies in this test.
  let mentions = true, newest = 1200, oldest = 1, mark = '0', saved = '';
  const seen: string[] = [];
  globalThis.fetch = async (input) => {
    const u = new URL(String(input));
    assert.equal(u.hostname, 'api.x.com');
    const since = mentions ? Number(u.searchParams.get('since_id')) : oldest - 1;
    const ids = Array.from({ length: newest - since }, (_, i) => newest - i);
    const index = Number(u.searchParams.get('pagination_token') || 0);
    const data = ids.slice(index, index + 100).map(id => ({ id: String(id), author_id: '92', sender_id: '92', dm_conversation_id: '92-1', text: 'qa' }));
    return Response.json({ data, meta: { next_token: index + 100 < ids.length ? String(index + 100) : undefined } });
  };
  const poll = () => xPollStream(mark, saved, 25,
    token => mentions ? xMentionScan('fake', '1', mark, token) : xDmScan('fake', mark, token),
    payload => mentions ? xMentionList('1', payload, mark) : xDmList('1', payload, mark),
    async m => { seen.push(m.extId); return true; });
  let r = await poll();
  assert.equal(r.mark, '0'); assert.equal(r.taken, 0); assert.ok(r.resume, 'persist only continuation after incomplete eight-page scan');
  saved = r.resume;
  r = await poll();
  assert.equal(r.mark, '25'); assert.equal(r.taken, 25);
  assert.deepEqual(seen, Array.from({ length: 25 }, (_, i) => 'xp' + (i+1)), 'oldest tail first');
  mark = r.mark; saved = r.resume;
  for (let i = 0; i < 150 && Number(mark) < newest; i++) { r = await poll(); mark = r.mark; saved = r.resume; }
  assert.equal(mark, String(newest));
  assert.deepEqual(seen, Array.from({ length: newest }, (_, i) => 'xp' + (i+1)), 'all 1,200 mentions, in order, exactly once');
  // DMs use no since filter; the boundary is determined from the actual event IDs instead.
  mentions = false; newest = 940; mark = '10'; saved = ''; seen.length = 0;
  for (let i = 0; i < 100 && Number(mark) < newest; i++) { r = await poll(); mark = r.mark; saved = r.resume; }
  assert.equal(mark, String(newest));
  assert.deepEqual(seen, Array.from({ length: newest - 10 }, (_, i) => 'xd' + (i+11)), 'all 930 private messages exactly once');
  const invalid = await xPollStream('12', JSON.stringify({ since: '10', token: 'stale' }), 25,
    async token => { assert.equal(token, ''); return { state: 'failed' }; }, () => ({ items: [], cursor: '12' }), async () => true);
  assert.deepEqual(invalid, { mark: '12', resume: '', taken: 0 }, 'mismatched/expired continuation never advances the mark');
};
test().then(() => console.log('X paging safety cases passed')).catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { globalThis.fetch = fetchOrig; });
