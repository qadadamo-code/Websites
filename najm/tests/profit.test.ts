import assert from 'node:assert/strict';
import { profitOf } from '../lib/profit';
import { cleanProduct, parseProductsCsv } from '../lib/catalog';

// profit counts only products with a known cost and says what it left out
{
  const p = profitOf(
    [{ items: [{ name: 'قميص  أبيض', qty: 2, price: 300 }, { name: 'Cap', qty: 1, price: 100 }], discount: 50 },
     { items: [{ name: 'قميص أبيض', qty: 1, price: 300 }, { name: 'bad', qty: 0, price: 10 }], discount: null },
     { items: null }],
    [{ key: 'قميص أبيض', cost: 180 }, { key: 'cap', cost: null }, { key: 'free', cost: 0 }],
  );
  assert.equal(p.sales, 1000);
  assert.equal(p.known_sales, 900);
  assert.equal(p.cost, 540);
  assert.equal(p.profit, 360);
  assert.equal(p.margin, 40);
  assert.equal(p.discounts, 50);
  assert.deepEqual(p.missing, ['Cap']);
  assert.equal(p.rows.length, 1);
  assert.equal(p.rows[0].qty, 3);
}
// zero cost is a real cost; nothing sold gives no margin
{
  const p = profitOf([{ items: [{ name: 'Free', qty: 1, price: 20 }] }], [{ key: 'free', cost: 0 }]);
  assert.equal(p.profit, 20); assert.equal(p.margin, 100);
  assert.equal(profitOf([], []).margin, null);
}
// cost input: empty is unknown, zero is kept, a bad value is dropped
{
  const c = (v: unknown) => { const r = cleanProduct({ name: 'A', price: 10, cost: v }); assert.ok(r.ok); return r.ok ? r.product.cost : undefined; };
  assert.equal(c(''), null); assert.equal(c(undefined), null); assert.equal(c(0), 0); assert.equal(c('7.5'), 7.5); assert.equal(c(-1), null); assert.equal(c('x'), null);
}
// CSV with a cost column
{
  const r = parseProductsCsv('الاسم,السعر,التكلفة\nقميص,300,١٨٠\nكاب,100,\n');
  assert.equal(r.products.length, 2);
  assert.equal(r.products[0].product.cost, 180);
  assert.equal(r.products[1].product.cost, null);
}
console.log('profit tests passed');
