import assert from 'node:assert/strict';
import { checkPrices, cleanItems, itemKey, pagePrices } from '../lib/paymob';

// A visitor's browser sends the cart, so every line is checked against the owner's published page (acceptance COM-02).
const page = `<html><body>
<div class="card"><h3>كنافة بالقشطة</h3><span>120 ج.م</span>
  <button data-najm-pay data-name="كنافة بالقشطة" data-price="120" hidden>ادفع</button></div>
<div data-najm-product><select data-najm-option><option>M</option><option>XL</option></select>
  <button data-najm-pay data-name="Hoodie" data-price="650" hidden>Buy</button></div>
<script type="application/json" id="najm-prices">[{"name":"Hoodie / XL","price":700},{"name":"بسبوسة","price":"٨٠"}]</script>
<script>var menu = [{ name: "قطايف", desc: "بالمكسرات", price: 95 }, { title: 'Basbousa Box', amount: 240 }];</script>
<p>توصيل داخل المدينة. شاي كرك بسعر 35 جنيه للكوب.</p>
</body></html>`;

const ok = (items: { name: string; price: number; qty: number; variant?: string }[]) => checkPrices(items, page);

assert.equal(ok([{ name: 'كنافة بالقشطة', price: 120, qty: 2 }]).ok, true);
assert.deepEqual(ok([{ name: 'كنافة بالقشطة', price: 12, qty: 2 }]), { ok: false, bad: ['كنافة بالقشطة'] }, 'an edited price is refused');
assert.equal(ok([{ name: 'كنافة بالقشطة', price: 119.99, qty: 1 }]).ok, false, 'even by one piastre');
assert.equal(ok([{ name: 'منتج لا وجود له', price: 5, qty: 1 }]).ok, false, 'an item the page does not sell is refused');
// Options: the option's own price wins; without one the product price applies.
assert.equal(ok([{ name: 'Hoodie', price: 700, qty: 1, variant: 'XL' }]).ok, true);
assert.equal(ok([{ name: 'Hoodie', price: 650, qty: 1, variant: 'XL' }]).ok, false, 'XL cannot be bought at the base price');
assert.equal(ok([{ name: 'Hoodie', price: 650, qty: 1, variant: 'M' }]).ok, true);
// Arabic digits in the list, names from the page's own scripts, and a name with its price nearby in the text.
assert.equal(ok([{ name: 'بسبوسة', price: 80, qty: 1 }]).ok, true);
assert.equal(ok([{ name: 'قطايف', price: 95, qty: 3 }]).ok, true);
assert.equal(ok([{ name: 'Basbousa Box', price: 240, qty: 1 }]).ok, true);
assert.equal(ok([{ name: 'شاي كرك', price: 35, qty: 1 }]).ok, true);
assert.equal(ok([{ name: 'شاي كرك', price: 3, qty: 1 }]).ok, false, '3 is not the 35 written beside the name');
// One bad line stops the whole cart and names the line.
assert.deepEqual(ok([{ name: 'قطايف', price: 95, qty: 1 }, { name: 'بسبوسة', price: 1, qty: 1 }]).bad, ['بسبوسة']);
assert.ok(pagePrices(page).get('hoodie / xl')?.has(70000));

// The cart itself: shape and limits.
assert.equal(cleanItems([]), null);
assert.equal(cleanItems([{ name: 'x', price: -5, qty: 1 }]), null, 'no negative price');
assert.equal(cleanItems([{ name: 'x', price: 10, qty: 0 }]), null);
assert.equal(cleanItems([{ name: 'x', price: 10, qty: 1000 }]), null);
assert.equal(cleanItems([{ name: '', price: 10, qty: 1 }]), null);
assert.equal(cleanItems(Array.from({ length: 41 }, () => ({ name: 'x', price: 1, qty: 1 }))), null);
assert.deepEqual(cleanItems([{ title: ' Tea  Box ', amount: '10.005', quantity: 2.9, option: ' L ' }]), [{ name: 'Tea Box', price: 10.01, qty: 2, variant: 'L' }]);
// Stock rows are keyed by product and option, whatever the spacing, case or digit script.
assert.equal(itemKey({ name: 'Hoodie', variant: 'XL' }), 'hoodie / xl');
assert.equal(itemKey({ name: '  كنافة   ١٢  ' }), 'كنافة 12');

console.log('Checkout price cases passed');
