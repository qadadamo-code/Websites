import assert from 'node:assert/strict';
import { hidePrivatePhone, exposedCount, phoneForms, NO_REAL } from '@/lib/privatePhone';
import { csvCell } from '@/lib/csv';
import { returnOwed } from '@/lib/store';
import { dropTranslations, pageLang } from '@/lib/catalog';
import { localRecords, serverChecks } from '@/lib/sitecheck';
import { needsOf } from '@/lib/safeRuntime';
import { inspectSystemQuality } from '@/lib/systemQuality';
import { SYSTEM_DB_DOC, PAY_DOC, briefMessage } from '@/lib/prompt';

// private account number
assert.deepEqual(phoneForms('01012345678'), ['201012345678', '01012345678']);
assert.deepEqual(phoneForms('+20 101 234 5678'), ['201012345678', '01012345678']);
const page = '<html lang="ar"><body><a href="https://wa.me/201012345678?text=hi">اطلب</a><footer>اتصل: <a href="tel:+201012345678">010 1234 5678</a></footer><script>var WA="201012345678";</script></body></html>';
assert.equal(exposedCount(page, '01012345678'), 2);
const h1 = hidePrivatePhone(page, '01012345678', { ownerText: 'ابن لي متجرا' });
assert.equal(h1.removed, 2);
assert.ok(h1.html.includes('wa.me/201012345678'), 'the order link keeps its destination');
assert.ok(h1.html.includes('var WA="201012345678"'), 'script code is not touched');
assert.ok(!/tel:/.test(h1.html) && !/010 1234 5678/.test(h1.html));
assert.ok(h1.html.includes('data-najm-needs='));
// the owner typed the number: untouched
assert.equal(hidePrivatePhone(page, '01012345678', { ownerText: 'رقمي ٠١٠١٢٣٤٥٦٧٨ ضعه في الموقع' }).removed, 0);
// it was already public before this edit: untouched
assert.equal(hidePrivatePhone(page, '01012345678', { ownerText: 'غيّر اللون', baseHtml: page }).removed, 0);
// no real data asked: gone everywhere, also from the link and the script
const h2 = hidePrivatePhone(page, '01012345678', { ownerText: 'متجر تجريبي بدون أي معلومات حقيقية' });
assert.ok(!h2.html.includes('1012345678'));
assert.ok(NO_REAL.test('لا تستخدم أرقاما حقيقية') && NO_REAL.test('no real data please') && !NO_REAL.test('متجر حقيقي للعطور'));
assert.equal(hidePrivatePhone('<p>01012345678</p>', null).removed, 0);

// csv
assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
assert.equal(csvCell('+201012345678'), "'+201012345678");
assert.equal(csvCell('-56'), '-56');
assert.equal(csvCell('@sum'), "'@sum");
assert.equal(csvCell('عميل, QA'), '"عميل, QA"');
assert.equal(csvCell(null), '');
assert.equal(csvCell(254), '254');

// return value after the order discount
const order = { items: [{ price: 120, qty: 2 }, { price: 40, qty: 1 }], discount: 56 };
assert.equal(returnOwed([{ price: 120, qty: 1 }], order), 96);
assert.equal(returnOwed([{ price: 120, qty: 1 }]), 120);
assert.equal(returnOwed([{ price: 120, qty: 1 }], { items: order.items, discount: 0 }), 120);

// a two-language page lists each product once
const four = [{ name: 'دفتر QA', price: 120 }, { name: 'QA Notebook', price: 120 }, { name: 'قلم QA', price: 40 }, { name: 'QA Pen', price: 40 }];
assert.deepEqual(dropTranslations(four, 'ar').map((p) => p.name), ['دفتر QA', 'قلم QA']);
assert.deepEqual(dropTranslations(four, 'en').map((p) => p.name), ['QA Notebook', 'QA Pen']);
assert.equal(dropTranslations([...four, { name: 'Bag', price: 300 }]).length, 5);
assert.equal(dropTranslations([{ name: 'دفتر', price: 120 }, { name: 'Pen', price: 40 }]).length, 2);
assert.equal(pageLang('<html lang="en" dir="ltr">'), 'en');

// a glued attribute is not a need
assert.deepEqual(needsOf(`<a data-najm-needs="'+NEED+'">x</a><a data-najm-needs="ابعت رقم الواتساب">y</a>`), ['ابعت رقم الواتساب']);

// data operations reached through a helper are still seen
const sys = `<main><h1>x</h1><nav><button>a</button></nav></main><meta name="viewport" content="width=device-width"><style>@media(max-width:600px){}</style><script>function getDb(){return window.najm&&najm.db}window.addEventListener('najm-ready',init);if(window.najmReady)init();async function init(){const rows=await getDb().list('invoices')}</script>`;
assert.ok(!inspectSystemQuality(sys).failed.includes('data-api'));
assert.ok(inspectSystemQuality('<main><h1>x</h1></main>').failed.includes('data-api'));

// builder rules are in the prompt
assert.ok(/String\(a\) === String\(b\)/.test(SYSTEM_DB_DOC) && /toISOString/.test(SYSTEM_DB_DOC) && /apostrophe/.test(SYSTEM_DB_DOC));
assert.ok(/ONE NAME PER PRODUCT/.test(PAY_DOC) && /najm\.track is not a checkout/.test(PAY_DOC));
assert.ok(/THE ACCOUNT NUMBER IS PRIVATE/.test(briefMessage('x', 'store', '01012345678')));
assert.ok(!briefMessage('x', 'system', '01012345678').includes('01012345678'));
// a store that keeps its records in the visitor's browser is flagged; a cart is not
assert.deepEqual(localRecords(`<script>localStorage.setItem('atlas_orders',x);localStorage.setItem("atlas_cart",y);localStorage.setItem('lang','ar')</script>`), ['atlas_orders']);
assert.ok(serverChecks('<html><body>' + 'x'.repeat(300) + `<script>localStorage.setItem('stock_v1','{}')</script></body></html>`).some((i) => i.id === 'localstore' && i.level === 'warn'));
console.log('qa-round6 ok');

// round 7: a system's declared rules
import { readSchema, schemaToSeed } from '@/lib/systemSchema';
import fs from 'node:fs';
const sch = readSchema(`<script type="application/json" id="najm-schema">{"invoices":[{"key":"qty","type":"number","required":true,"min":1},{"key":"discount","type":"number","min":0,"max":100},{"key":"status","type":"select","options":["paid","unpaid","paid"]},{"key":"bad key!","type":"text"},{"key":"x","type":"weird"},{"key":"qty","type":"text"}],"Bad Name":[{"key":"a"}],"empty":[]}</script>`);
assert.equal(sch.length, 1);
assert.deepEqual(sch[0].fields.map((f) => f.key), ['qty', 'discount', 'status', 'x']);
assert.deepEqual(sch[0].fields[0], { key: 'qty', type: 'number', required: true, min: 1 });
assert.deepEqual(sch[0].fields[2].options, ['paid', 'unpaid']);
assert.equal(sch[0].fields[3].type, 'text');
assert.deepEqual(readSchema('<script id="najm-schema">{broken</script>'), []);
assert.deepEqual(readSchema('<p>none</p>'), []);
const two = [{ name: 'a', fields: sch[0].fields }, { name: 'b', fields: sch[0].fields }, { name: 'c', fields: sch[0].fields }];
assert.deepEqual(schemaToSeed(two, ['a'], ['b']).map((d) => d.name), ['c'], 'never over the owner rules, never over existing records');
assert.ok(/id="najm-schema"/.test(SYSTEM_DB_DOC));
const v102 = fs.readFileSync('supabase/schema_v102_ref_check_on_change.sql', 'utf8');
assert.ok(/NAJM_INVALID:%:min/.test(v102) && /NAJM_INVALID:%:max/.test(v102) && !/\bdrop\b|\bdelete\b|\bupdate\s+public/i.test(v102));
console.log('qa-round7 ok');

// round 8: the page's own product list follows the owner's catalogue price
import { applyCatalog, readCatalog } from '@/lib/catalog';
const cat = readCatalog([{ key: 'دفتر qa', name: 'دفتر QA', price: 130, active: true, options: [] }]);
assert.equal(cat.length, 1, 'catalogue row read');
const shopPage = `<html><body><span data-najm-price="دفتر QA">120</span><script type="application/json" id="najm-prices">[{"name":"دفتر QA","price":120},{"name":"قلم QA","price":40}]</script><script>const PRODUCTS=[{id:"nb",name:"دفتر QA",nameEn:"QA Notebook",price:120,stock:25},{id:"pen",name:"قلم QA",price:40}];</script></body></html>`;
const served = applyCatalog(shopPage, cat);
assert.ok(served.includes('name:"دفتر QA",nameEn:"QA Notebook",price:130'), 'script list follows the catalogue');
assert.ok(served.includes('{"name":"دفتر QA","price":130}'), 'price list follows the catalogue');
assert.ok(served.includes('name:"قلم QA",price:40'), 'a product outside the catalogue is untouched');
assert.ok(served.includes('<span data-najm-price="دفتر QA">130'));
assert.equal(applyCatalog(shopPage, []), shopPage);
console.log('qa-round8 ok');
