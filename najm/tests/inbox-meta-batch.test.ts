import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

// Real webhook route with a fake Supabase transport. Test the durable-before-ack boundary without contacting a
// provider, delivering messages, or reading/writing production. Force env before importing modules which capture it.
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://qa.invalid';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'qa-fixture-not-a-secret';
process.env.NAJM_CRON_SECRET = 'qa-fixture-not-a-production-secret';
const channel = '00000000-0000-4000-8000-000000000001';
const phone = '123456789', secret = 'x'.repeat(32);
const seen = new Set<string>();
let fail = '', writes = 0;
const orig = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  assert.equal(u.hostname, 'qa.invalid', 'no external network calls');
  const rpc = u.pathname.split('/').pop();
  const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}');
  assert.equal(body.p_secret, process.env.NAJM_CRON_SECRET);
  if (rpc === 'najm_inbox_channel_secret') {
    assert.equal(body.p_channel, channel);
    return Response.json({ id: channel, kind: 'whatsapp', external_id: phone, secret: { app_secret: secret }, hook_key: 'qa', active: true });
  }
  if (rpc === 'najm_inbox_in') {
    assert.equal(body.p_channel, channel); writes++;
    if (body.p_ext_id === fail) return Response.json({ message: 'synthetic DB refused write', code: 'QA' }, { status: 503 });
    seen.add(body.p_ext_id);
    // Keep the post-response answer worker a no-op: this test only exercises durable intake and replay.
    return Response.json({ conv: 'qa', project: 'qa', dup: true });
  }
  throw new Error('Unexpected RPC in webhook intake test: ' + rpc);
};
const batch = (prefix: string, n: number) => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages',
  value: { metadata: { phone_number_id: phone }, messages: Array.from({ length: n }, (_, i) => ({ from: '1234567890', id: prefix + i, type: 'text', text: { body: 'QA message ' + i } })) } }] }] });
const test = async () => {
  const { POST } = await import('../app/api/inbox/hook/meta/[id]/route');
  const post = (raw: string, valid = true) => POST(new Request('https://qa.invalid/hook', { method: 'POST', body: raw, headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', valid ? secret : 'wrong').update(raw).digest('hex') } }), { params: Promise.resolve({ id: channel }) });
  assert.equal((await post(batch('wrong', 5), false)).status, 403);
  assert.equal(writes, 0);
  assert.equal((await post(batch('A', 45))).status, 200, 'full batch received');
  assert.equal(seen.size, 45, 'all 45 durable writes preceded ack, not capped at 20');
  fail = 'B21';
  assert.equal((await post(batch('B', 45))).status, 503, 'refused partial persistence requests provider replay');
  assert.equal(seen.size, 45+21);
  fail = '';
  assert.equal((await post(batch('B', 45))).status, 200);
  assert.equal(seen.size, 90, 'replay takes missing entries without losing earlier ones');
  console.log('Meta webhook route: signature, 45-message batch, DB failure/replay passed (mock transport)');
};
test().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { globalThis.fetch = orig; });
