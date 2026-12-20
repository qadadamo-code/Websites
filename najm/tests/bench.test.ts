import assert from 'node:assert/strict';
import { BENCH_BRIEFS, BENCH_BUDGET_USD, benchAllowed, benchCost, benchMessage, benchWorstCase, signals } from '../lib/bench';
import { craftFor } from '../lib/craft';

assert.ok(BENCH_BRIEFS.length >= 8 && BENCH_BRIEFS.length <= 12);
assert.equal(new Set(BENCH_BRIEFS.map((b) => b.id)).size, BENCH_BRIEFS.length);
assert.ok(BENCH_BRIEFS.some((b) => b.kind === 'system') && BENCH_BRIEFS.some((b) => b.kind === 'store'));

// The two variants differ by the craft text and by nothing else.
for (const b of BENCH_BRIEFS) {
  const craft = benchMessage(b, 'craft'), plain = benchMessage(b, 'plain');
  const guide = craftFor(b.kind, false);
  assert.ok(craft.includes(guide), b.id);
  assert.ok(!plain.includes(guide.slice(0, 200)), b.id);
  assert.equal(craft.length - plain.length, guide.length, b.id);
  assert.ok(plain.includes(b.ar) && craft.includes(b.ar));
}

const page = `<!doctype html><html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width"><style>
@media (max-width:640px){a{b:c}} @keyframes in{from{opacity:0}} header{position:sticky} [data-theme=dark]{x:y}</style></head><body>
<section><h1>ركن الشام</h1><svg viewBox="0 0 1 1"></svg><button>اطلب</button><span data-najm-needs="phone">رقمك</span></section>
<section><form><button>أرسل</button></form><p>+500 عميل سعيد و10 سنوات خبرة</p><img src="a.webp"></section>
<script>addEventListener('scroll', f); najm.db.list('orders'); najm.db.add("orders", {}); najm.db.list('items');</script></body></html>`;
const s = signals(page);
assert.equal(s.sections, 2); assert.equal(s.inlineSvg, 1); assert.equal(s.images, 1); assert.equal(s.keyframes, 1); assert.equal(s.mediaQueries, 1);
assert.equal(s.scrollWork, true); assert.equal(s.sticky, true); assert.equal(s.forms, 1); assert.equal(s.buttons, 2); assert.equal(s.needs, 1);
assert.equal(s.hasViewport, true); assert.equal(s.rtl, true); assert.equal(s.darkMode, true); assert.equal(s.dbCollections, 2);
assert.equal(s.fakeProof, 2, 'invented numbers are counted');
assert.ok(s.visibleChars > 20 && s.visibleChars < 120, 'styles and scripts are not counted as text');
const empty = signals('');
assert.equal(empty.bytes, 0); assert.equal(empty.sections, 0); assert.equal(empty.scrollWork, false);

// Spending limit: 5 USD in total, a failed run with no token count is counted at the worst case, an unknown model never runs.
assert.equal(BENCH_BUDGET_USD, 5);
assert.ok(Math.abs(benchCost({ model: 'claude', in_tok: 10000, out_tok: 30000, outcome: 'ok' }) - 0.352) < 1e-9);
assert.equal(benchCost({ model: 'claude', in_tok: 0, out_tok: 0, outcome: 'timeout' }), benchWorstCase('claude'));
assert.equal(benchCost({ model: 'claude', in_tok: 0, out_tok: 0, outcome: 'ok' }), 0);
assert.ok(benchWorstCase('claude') > 0.5 && benchWorstCase('claude') < 0.6);
assert.equal(benchAllowed(0, 'claude'), true);
assert.equal(benchAllowed(4.5, 'claude'), false, 'a run that could pass the limit does not start');
assert.equal(benchAllowed(4.5, 'gemini38'), true);
assert.equal(benchAllowed(0, 'opus'), false);
console.log(`Benchmark cases passed (${BENCH_BRIEFS.length} briefs)`);
