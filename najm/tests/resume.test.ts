import assert from 'node:assert/strict';
import { isResume, makeCut, cleanCut, builtParts, looksCut, resumeBlock } from '../lib/resume';
import { cleanBrain } from '../lib/brain';

// "carry on" in the forms owners type, and what is a real request instead
for (const t of ['كمّل الباقي', 'كمل الباقي', 'كمل', 'أكمل', 'اكمل الموقع', 'كمّل الباقي.', 'يلا كمل', 'تابع', 'كمّل باقي الأقسام', 'استكمل البناء', 'كملي الباقي', 'continue', 'Continue the rest', 'keep going', 'finish the rest', 'carry on!'])
  assert.ok(isResume(t), 'resume: ' + t);
for (const t of ['', 'كمّل الباقي وغيّر اللون للأزرق وأضف صفحة منتجات جديدة', 'غيّر العنوان', 'أكمل تسجيل الدخول بجوجل', 'أضف قسم الأسعار', 'continue with a blue theme and a new pricing table please', 'finish', 'كمل ' + 'x'.repeat(90)])
  assert.ok(!isResume(t), 'not resume: ' + t);

// the save point keeps the first request even when the continuation itself is cut
{
  const now = new Date('2026-12-21T08:00:00Z');
  const c1 = makeCut('  موقع لمطعم\nمشويات مع منيو وحجز  ', ['منيو', 'حجز', ''], undefined, now)!;
  assert.deepEqual(c1, { at: now.toISOString(), ask: 'موقع لمطعم مشويات مع منيو وحجز', reqs: ['منيو', 'حجز'] });
  const c2 = makeCut('كمّل الباقي', [], c1, new Date('2026-12-21T09:00:00Z'))!;
  assert.equal(c2.ask, c1.ask); assert.deepEqual(c2.reqs, c1.reqs); assert.equal(c2.at, '2026-12-21T09:00:00.000Z');
  assert.equal(makeCut('أضف متجراً', ['متجر'], c1, now)!.ask, 'أضف متجراً', 'a new request replaces the old save point');
  assert.equal(makeCut('   ', [], undefined, now), undefined);
  assert.equal(makeCut('x'.repeat(5000), [], undefined, now)!.ask.length, 2000);
}
// reading it back from the project's memory
{
  const now = Date.parse('2026-12-21T08:00:00Z');
  const ok = { at: '2026-12-20T08:00:00Z', ask: 'موقع', reqs: ['a', 5, 'b'] };
  assert.deepEqual(cleanCut(ok, now), { at: ok.at, ask: 'موقع', reqs: ['a', 'b'] });
  assert.equal(cleanCut({ ...ok, at: '2026-11-01T00:00:00Z' }, now), undefined, 'older than two weeks');
  assert.equal(cleanCut({ ...ok, at: 'soon' }, now), undefined); assert.equal(cleanCut({ ...ok, ask: '' }, now), undefined);
  assert.equal(cleanCut(null, now), undefined); assert.equal(cleanCut('x', now), undefined);
  const fresh = { at: new Date().toISOString(), ask: 'موقع', reqs: ['a'] };
  assert.deepEqual(cleanBrain({ cut: fresh, reqs: ['a'] }).cut, fresh, 'the project memory keeps it');
  assert.ok(!('cut' in cleanBrain({ cut: { at: 'x', ask: 'y' } })));
}
// what the saved page holds, and whether it stops early
{
  const page = `<!DOCTYPE html><html><head><style>h1{color:red}</style></head><body><nav id="top"></nav><section id="hero"><h1>مشويات <b>البيت</b></h1></section><script>var h2='<h2>no</h2>'</script><section id="menu"><h2>المنيو</h2></section>\n</body>\n</html>`;
  assert.deepEqual(builtParts(page), ['<nav id="top">', '<section id="hero">', 'h1: مشويات البيت', '<section id="menu">', 'h2: المنيو']);
  assert.ok(looksCut(page), 'no footer and no script after the last section');
  const whole = page.replace('\n</body>', '<footer>x</footer><script>1</script>\n</body>');
  assert.ok(!looksCut(whole));
  const cut = { at: 'x', ask: 'موقع لمطعم مشويات', reqs: ['منيو', 'حجز طاولة'] };
  const b = resumeBlock(cut, page);
  assert.match(b, /"""موقع لمطعم مشويات"""/); assert.match(b, /1\. منيو\n2\. حجز طاولة/); assert.match(b, /- <section id="menu">/);
  assert.match(b, /add the footer/); assert.match(b, /<najm-patch> blocks only/);
  assert.doesNotMatch(resumeBlock(cut, whole), /add the footer/);
  assert.doesNotMatch(resumeBlock({ ...cut, reqs: [] }, whole), /Everything that request needs/);
}
console.log('Resume cases passed');
