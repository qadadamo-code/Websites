import assert from 'node:assert/strict';
import { wholeNote, plainReport, stats } from '../lib/report';
import { finishedWell } from '../lib/models';
import { askedCount, TEXT_ONLY } from '../lib/contentAsk';
import { stubAlerts, serverChecks, visitorProblems } from '../lib/sitecheck';
import { applyOp, globalValue } from '../lib/visualEdit';
import { qualityGate } from '../lib/qualityGate';

// a note from the model is kept only when it is whole
assert.equal(finishedWell('stop'), true);
assert.equal(finishedWell('length'), false);
assert.equal(wholeNote('مساء الخير يا فندم، ده ملخص النهاردة لـ "بدر للتجربة":\n\n-', 'length'), '');
assert.equal(wholeNote('مساء الخير يا فندم، ده ملخص النهاردة لـ "بدر للتجربة":\n\n-', 'stop'), '');
assert.equal(wholeNote('قصير.', 'stop'), '');
const full = 'أكتر حاجة اتطلبت النهاردة كانت جلسة التصوير الخارجية، ومعظم الطلبات جت بعد 8 بالليل. تحب نعمل عرض للجلسات الصباحية؟';
assert.equal(wholeNote(full, 'stop'), full);
assert.equal(wholeNote(full, 'length'), '');
// the numbers are complete even with nothing but visits
const s = stats([{ type: 'visit', data: {}, total: null }, { type: 'visit', data: {}, total: null }]);
const txt = plainReport('بدر للتجربة', s, 'week');
for (const part of ['0 طلب', '0 حجز', '2 زيارة', '0 رسالة']) assert(txt.includes(part), part);

// the count the owner wrote wins
assert.equal(askedCount('منشور نصي واحد عن العرض'), 1);
assert.equal(askedCount('منشور واحد'), 1);
assert.equal(askedCount('one post about the offer'), 1);
assert.equal(askedCount('اكتب 4 منشورات عن رمضان'), 4);
assert.equal(askedCount('عروض رمضان'), null);
assert.equal(TEXT_ONLY.test('منشور نصي واحد'), true);
assert.equal(TEXT_ONLY.test('منشور عن العرض'), false);

// a menu that answers with "available in the full version" is reported, a real validation message is not
const page = (js: string) => `<!doctype html><html><head><title>x</title></head><body><main>${'<p>نص</p>'.repeat(30)}</main><div class="burger" onclick="openMenu()"></div><script>${js}</script></body></html>`;
const stub = page(`function openMenu(){alert('القائمة ستكون متاحة في النسخة الكاملة')}`);
const real = page(`function openMenu(){document.body.classList.toggle('open')}function save(){alert('اكتب الاسم أولاً')}`);
assert.equal(stubAlerts(stub).length, 1);
assert.equal(stubAlerts(real).length, 0);
assert.equal(stubAlerts(page(`function a(){alert("Coming soon")}`)).length, 1);
assert(serverChecks(stub).some((i) => i.id === 'stub' && i.level === 'warn'));
assert(!serverChecks(real).some((i) => i.id === 'stub'));
assert(visitorProblems(stub).some((x) => x.id === 'stub'));
// it is a warning, so it never blocks a save by itself
assert.equal(qualityGate({ html: stub, baseHtml: real, published: false }).verdict, 'save');

// the site-wide menus can show what is in effect
const withG = applyOp(real, { t: 'gstyle', target: 'buttons', style: { 'border-radius': '12px' } });
assert.equal(globalValue(withG, 'buttons', 'border-radius'), '12px');
assert.equal(globalValue(withG, 'body', 'font-size'), '');
assert.equal(globalValue(real, 'buttons', 'border-radius'), '');
console.log('Business QA cases passed');
