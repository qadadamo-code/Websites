import assert from 'node:assert/strict';
import { buildFeed, feedId } from '../lib/feed';
import { readCatalog } from '../lib/catalog';

const rows = readCatalog([
  { key: 'فستان سهرة', name: 'فستان سهرة', price: 900, compare_at: 1200, image: 'https://a.example/1.jpg', images: ['https://a.example/1.jpg', 'https://a.example/2.jpg'], category: 'فساتين', collections: ['عروض الشتاء'], sku: 'DR-01', options: [{ label: 'M' }, { label: 'L' }], active: true },
  { key: 'شال', name: 'شال <حرير> & "قطن"', price: 150, active: true },
  { key: 'مخفي', active: false },
]);
const { xml, count, noPhoto } = buildFeed({ rows, currency: 'EGP', store: 'متجر ريم', link: 'https://reem.example/', stock: { 'شال': 0 } });
assert.equal(count, 2, 'hidden products are left out');
assert.equal(noPhoto, 1);
assert.ok(xml.includes('<g:id>DR-01</g:id>'), 'the SKU is the id');
assert.ok(xml.includes('<g:price>1200.00 EGP</g:price>') && xml.includes('<g:sale_price>900.00 EGP</g:sale_price>'), 'a compare-at price becomes the regular price and the catalogue price the sale price');
assert.ok(xml.includes('<g:additional_image_link>https://a.example/2.jpg</g:additional_image_link>'));
assert.equal((xml.match(/https:\/\/a\.example\/1\.jpg/g) || []).length, 1, 'the main photo is not repeated');
assert.ok(xml.includes('<g:custom_label_0>عروض الشتاء</g:custom_label_0>'));
assert.ok(xml.includes('شال &lt;حرير&gt; &amp; &quot;قطن&quot;'), 'names are escaped');
assert.ok(/<item><g:id>najm-[a-z0-9]+<\/g:id><title>شال[\s\S]*?<g:availability>out_of_stock<\/g:availability>/.test(xml), 'no stock left means out of stock');
assert.equal(feedId({ key: 'x', sku: null }), feedId({ key: 'x', sku: null }), 'ids are stable');
assert.notEqual(feedId({ key: 'x', sku: null }), feedId({ key: 'y', sku: null }));
assert.ok(xml.startsWith('<?xml') && xml.includes('xmlns:g="http://base.google.com/ns/1.0"'));
console.log('feed ok');
