import assert from 'node:assert/strict';
import { qualityGate, partialLine, pageMoved, gateEvidence } from '../lib/qualityGate';

const page = (body: string, script = 'var a = 1;') =>
  `<!doctype html><html lang="ar" dir="rtl"><head><title>t</title></head><body>${body}${'<p>نص</p>'.repeat(30)}<script>${script}</script></body></html>`;
const good = page('<h1>مرحبا</h1>');
const edited = page('<h1>أهلا</h1>');
const broken = page('<h1>أهلا</h1>', 'function (');

// First build
assert.equal(qualityGate({ html: good, published: false }).verdict, 'save');
const first = qualityGate({ html: broken, published: false });
assert.equal(first.verdict, 'save', 'a first build has no working page to protect');
assert.ok(first.fresh.some((i) => i.id === 'syntax'), 'but the problem is reported');

// Edits
assert.equal(qualityGate({ html: good, baseHtml: good + '\n', published: true }).verdict, 'no_change', 'an edit that changed nothing is not saved');
assert.equal(qualityGate({ html: edited, baseHtml: good, published: false }).verdict, 'save');
assert.equal(qualityGate({ html: edited, baseHtml: good, published: true }).verdict, 'save');
assert.equal(qualityGate({ html: broken, baseHtml: good, published: true }).verdict, 'draft', 'a live site never gets a page the edit broke');
assert.equal(qualityGate({ html: broken, baseHtml: good, published: false }).verdict, 'reject', 'an edit must not replace a working page with a broken one');
assert.equal(qualityGate({ html: edited, baseHtml: good, published: true, draftOpen: true }).verdict, 'draft', 'an open draft keeps collecting edits');

// A problem that was already there is not blamed on this edit
const brokenBase = page('<h1>مرحبا</h1>', 'function (');
const still = qualityGate({ html: broken, baseHtml: brokenBase, published: false });
assert.equal(still.verdict, 'save');
assert.equal(still.fresh.length, 0);
assert.equal(still.critical.length, 1);

// A cut page is refused on edit
assert.equal(qualityGate({ html: '<div>x</div>', baseHtml: good, published: false }).verdict, 'reject');

// Owner markers and partial patches are counted, never hidden
const marked = page('<h1>مرحبا</h1><span data-najm-needs="rating">4.8</span><b data-najm-needs="price">100</b>');
assert.equal(qualityGate({ html: marked, published: false }).needs, 2);
assert.equal(qualityGate({ html: edited, baseHtml: good, published: false, patchesTotal: 3, patchesMissed: 1 }).partial, true);
assert.equal(partialLine(3, 0), '');
assert.match(partialLine(3, 1), /1 من 3/);

// A build must not write over a page that changed while it was running.
assert.equal(pageMoved(good, good), false);
assert.equal(pageMoved(good, edited), true);
assert.equal(pageMoved(null, ''), false);

// The kept evidence names the engine and never carries page or request text.
{
  const gi = { html: edited, baseHtml: good, published: true, patchesTotal: 3, patchesMissed: 1 };
  const ev = gateEvidence('wa', { project: 'p1', kind: 'system', model: 'm' }, gi, qualityGate(gi));
  assert.equal(ev.engine, 'FAST'); assert.equal(ev.target, 'FULL_STACK'); assert.equal(ev.edit, true); assert.equal(ev.missed, 1);
  assert.ok(!JSON.stringify(ev).includes('أهلا'), 'no page text in the evidence');
  const shop = { html: good.replace('var a = 1;', 'najm.pay.checkout([])'), published: false };
  assert.equal(gateEvidence('web', { project: 'p2', kind: 'website' }, shop, qualityGate(shop)).engine, 'COMMERCE');
}
console.log('Quality gate cases passed');
