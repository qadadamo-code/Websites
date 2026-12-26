import assert from 'node:assert/strict';
import { applyCatalog, catalogCheck, catalogPrice, cleanOptions, cleanProduct, parseProductsCsv, readCatalog, seedFromPage, type CatRow } from '../lib/catalog';
import { checkPrices } from '../lib/paymob';

const rows: CatRow[] = readCatalog([
  { key: 'عباية سوداء', name: 'عباية سوداء', price: 950, options: [{ label: 'XL', price: 990 }, { label: 'M' }], active: true },
  { key: 'طرحة', active: false },
  { key: 'bad', name: 'bad', price: -4, active: true },
  'junk',
]);
assert.equal(rows.length, 2, 'a row with no valid price is dropped, a hidden one is kept by key');
assert.equal(catalogPrice(rows[0]), 950);
assert.equal(catalogPrice(rows[0], 'xl'), 990, 'an option with its own price');
assert.equal(catalogPrice(rows[0], 'M'), 950, 'an option without a price takes the product price');
assert.equal(catalogPrice(rows[1]), null);

// checkout: the catalogue decides for its own products, everything else goes to the page check
let c = catalogCheck([{ name: 'عباية  سوداء', price: 950, qty: 1 }, { name: 'شنطة', price: 300, qty: 2 }], rows);
assert.deepEqual(c.bad, []); assert.equal(c.rest.length, 1); assert.equal(c.rest[0].name, 'شنطة');
c = catalogCheck([{ name: 'عباية سوداء', price: 1, qty: 1 }], rows);
assert.deepEqual(c.bad, ['عباية سوداء'], 'an edited price is refused');
c = catalogCheck([{ name: 'عباية سوداء', price: 950, qty: 1, variant: 'XL' }], rows);
assert.deepEqual(c.bad, ['عباية سوداء'], 'the option price applies, not the base price');
c = catalogCheck([{ name: 'عباية سوداء', price: 990, qty: 1, variant: 'XL' }], rows);
assert.deepEqual(c.bad, []);
c = catalogCheck([{ name: 'طرحة', price: 120, qty: 1 }], rows);
assert.deepEqual(c.bad, ['طرحة'], 'a hidden product cannot be ordered even if the page still shows it');
assert.equal(catalogCheck([{ name: 'x', price: 5, qty: 1 }], []).rest.length, 1, 'an empty catalogue changes nothing');

// the old page price stops working once the catalogue holds the product
const page = `<html><body><div data-najm-product><h3>عباية سوداء</h3><span data-najm-price="عباية سوداء">900</span> ج.م
<button data-najm-pay data-name="عباية سوداء" data-price="900">اطلب</button></div>
<button data-najm-pay data-name='طرحة' data-price='120'>اطلب</button>
<button data-najm-pay data-name="شنطة" data-price="300">اطلب</button></body></html>`;
assert.equal(checkPrices([{ name: 'عباية سوداء', price: 900, qty: 1 }], page).ok, true);
assert.deepEqual(catalogCheck([{ name: 'عباية سوداء', price: 900, qty: 1 }], rows).bad, ['عباية سوداء']);

// the page is served with the catalogue's prices
const served = applyCatalog(page, rows);
assert.match(served, /data-name="عباية سوداء" data-price="950"/);
assert.match(served, /data-najm-price="عباية سوداء">950</);
assert.match(served, /data-name='طرحة' data-price='120' data-najm-off="1" disabled>/, 'a hidden product is switched off');
assert.match(served, /data-name="شنطة" data-price="300"/, 'a product outside the catalogue is left alone');
assert.match(served, /<script type="application\/json" id="najm-catalog">\[\{"key":"عباية سوداء"/);
assert.ok(!served.includes('"key":"طرحة"'), 'hidden products are not listed for the page');
assert.ok(served.indexOf('id="najm-catalog"') < served.indexOf('</body>'));
assert.equal(applyCatalog(page, []), page, 'no catalogue, no change');
assert.equal(applyCatalog(served, rows).match(/data-najm-off="1"/g)!.length, 1, 'applying twice does not stack attributes');
const tricky = applyCatalog('<a data-najm-pay data-name="x">y</a>', readCatalog([{ key: 'x', name: '</script><img>', price: 5, active: true }]));
assert.ok(!/<\/script><img>/.test(tricky), 'a product name cannot close the JSON block');
assert.match(tricky, /data-name="x" data-price="5">/, 'a missing data-price is added');

// first fill from the page
const seed = seedFromPage(`<button data-najm-pay data-name="Hoodie" data-price="400">x</button>
<script type="application/json" id="najm-prices">[{"name":"Hoodie / XL","price":450},{"name":"Cap","price":"١٢٠"},{"name":"Cap","price":130}]</script>`);
assert.equal(seed.length, 2);
const hoodie = seed.find((s) => s.key === 'hoodie')!;
assert.equal(hoodie.name, 'Hoodie'); assert.equal(hoodie.price, 400);
assert.deepEqual(hoodie.options, [{ label: 'XL', price: 450 }]);
const cap = seed.find((s) => s.key === 'cap')!;
assert.equal(cap.price, 120); assert.equal(cap.unsure, true, 'two prices for one name are flagged for the owner');

// owner input
assert.deepEqual(cleanProduct({ name: '  ', price: 5 }), { ok: false, error: 'NAME' });
assert.deepEqual(cleanProduct({ name: 'a', price: 0 }), { ok: false, error: 'PRICE' });
assert.deepEqual(cleanProduct({ name: 'a', price: 5, image: 'javascript:alert(1)' }), { ok: false, error: 'IMAGE' });
const ok = cleanProduct({ name: ' قميص  أبيض ', price: '249.999', options: [{ label: 'L' }, { label: 'l' }, { label: 'XL', price: 270 }, 'S'] });
assert.ok(ok.ok); if (ok.ok) { assert.equal(ok.key, 'قميص أبيض'); assert.equal(ok.product.price, 250); assert.deepEqual(ok.product.options, [{ label: 'L' }, { label: 'XL', price: 270 }, { label: 'S' }]); }
assert.equal(cleanOptions('x').length, 0);
// a product sheet (CSV)
const sheet = parseProductsCsv('\uFEFFالاسم,السعر,الخيارات,التصنيف,image\n"عباية, مطرزة",١٢٠٠,M | L | XL=1300,عبايات,https://x.test/a.jpg\nطرحة,150,,,\nبدون سعر,,,,\nطرحة,160,,,\n');
assert.equal(sheet.error, undefined); assert.deepEqual(sheet.bad, [4], 'a row without a price is reported by its sheet line');
assert.equal(sheet.products.length, 2, 'a repeated name keeps the last row');
assert.equal(sheet.products[0].product.name, 'عباية, مطرزة'); assert.equal(sheet.products[0].product.price, 1200);
assert.deepEqual(sheet.products[0].product.options, [{ label: 'M' }, { label: 'L' }, { label: 'XL', price: 1300 }]);
assert.equal(sheet.products[0].product.category, 'عبايات'); assert.equal(sheet.products[1].product.price, 160);
assert.equal(parseProductsCsv('name;price\nCap;90\n').products[0].product.price, 90, 'semicolon sheets');
assert.equal(parseProductsCsv('a,b\n1,2').error, 'HEADER'); assert.equal(parseProductsCsv('').error, 'EMPTY');
assert.equal(parseProductsCsv('name,price,image\nx,5,javascript:alert(1)').bad.length, 1);
console.log('catalog: ok (checkout authority, served prices, seed, input)');

// v106: extra photos and collections
{
  const r = cleanProduct({ name: 'فستان', price: 900, images: 'https://a.example/1.jpg | https://a.example/2.jpg|https://a.example/1.jpg', collections: 'عروض الشتاء، جديد, عروض الشتاء' });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.product.images, ['https://a.example/1.jpg', 'https://a.example/2.jpg'], 'photos keep their order and drop repeats');
    assert.equal(r.product.image, 'https://a.example/1.jpg', 'the first photo becomes the main photo when none is given');
    assert.deepEqual(r.product.collections, ['عروض الشتاء', 'جديد'], 'collections drop repeats');
  }
  assert.deepEqual(cleanProduct({ name: 'x', price: 5, images: ['https://ok.example/a.png', 'http://not-secure.example/b.png'] }), { ok: false, error: 'IMAGE' }, 'a photo link that is not https is refused');
  const many = cleanProduct({ name: 'x', price: 5, images: Array.from({ length: 12 }, (_, i) => `https://p.example/${i}.jpg`) });
  assert.ok(many.ok && many.product.images.length === 8, 'at most 8 photos');
  const cat = readCatalog([{ key: 'فستان', name: 'فستان', price: 900, active: true, images: ['https://a.example/1.jpg', 'javascript:alert(1)'], collections: ['جديد'] }]);
  assert.deepEqual(cat[0].images, [], 'a bad link in the stored list empties the photo list rather than passing it to the page');
  assert.deepEqual(cat[0].collections, ['جديد']);
  const sheet2 = parseProductsCsv('الاسم,السعر,الصور,المجموعات\nفستان,900,https://a.example/1.jpg|https://a.example/2.jpg,جديد|عروض\n');
  assert.equal(sheet2.has?.images, true); assert.deepEqual(sheet2.products[0].product.collections, ['جديد', 'عروض']);
  assert.equal(parseProductsCsv('الاسم,السعر\nكاب,100\n').has?.images, false, 'a sheet without a photo column leaves saved photos alone');
}
console.log('catalog photos and collections ok');
