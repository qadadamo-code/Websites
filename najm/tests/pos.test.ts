import assert from 'node:assert/strict';
import { addLine, setLine, posTotals, posKey } from '../lib/pos';
import { itemKey } from '../lib/paymob';

let c = addLine([], { name: 'دفتر QA', price: 120 });
c = addLine(c, { name: 'دفتر  QA', price: 120 });
assert.equal(c.length, 1, 'the same product adds to its line'); assert.equal(c[0].qty, 2); assert.equal(c[0].key, 'دفتر qa', 'the stock key is the checkout key');
c = addLine(c, { name: 'عباية', variant: 'XL', price: 1300 });
assert.equal(c[1].key, 'عباية / xl'); assert.equal(c[1].variant, 'XL');
assert.deepEqual(posTotals(c, 40), { sub: 1540, disc: 40, total: 1500 });
assert.deepEqual(posTotals(c, 99999), { sub: 1540, disc: 1540, total: 0 }, 'a discount never passes the subtotal');
assert.deepEqual(posTotals(c, -5), { sub: 1540, disc: 0, total: 1540 });
c = setLine(c, 'دفتر qa', { qty: 5, price: 110 });
assert.equal(c[0].qty, 5); assert.equal(c[0].price, 110);
c = setLine(c, 'دفتر qa', { qty: 0 });
assert.equal(c.length, 1, 'a quantity of 0 removes the line');
assert.equal(setLine(c, 'عباية / xl', { qty: 5000 })[0].qty, 999, 'at most 999 pieces a line');
for (const x of [{ name: 'دفتر  QA' }, { name: 'عبايـة ٣', variant: 'XL' }, { name: 'Tom &amp; Jerry' }, { name: ' Mug ', variant: '' }]) assert.equal(posKey(x), itemKey(x), 'the shop key matches the checkout key');
console.log('pos ok');
