import assert from 'node:assert/strict';
import { invoiceHtml, invoiceNumber } from '../lib/invoice';

const order = {
  ref: 'njabcd2345xyz', status: 'cod', total: 1130, currency: 'EGP', method: 'cod', created_at: '2026-12-20T10:00:00Z',
  items: [{ name: 'عباية <b>سوداء</b>', qty: 1, price: 990, variant: 'XL' }, { name: 'طرحة', qty: 2, price: 75 }],
  customer: { name: '<script>alert(1)</script>', phone: '01000000000', address: 'شارع "النيل" 5', notes: "x' onload='y" },
  zone: 'القاهرة', coupon: 'EID', discount: 60, shipping: 50, tracking: 'TRK1', carrier: 'Bosta',
};
assert.equal(invoiceNumber(order.ref), 'ABCD2345');
const ar = invoiceHtml(order, { store: 'متجر & نور', ar: true });
assert.ok(!ar.includes('<script>alert(1)</script>') && ar.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'visitor text is escaped');
assert.ok(!ar.includes('<b>سوداء</b>') && !ar.includes("onload='y"));
assert.ok(ar.includes('متجر &amp; نور') && ar.includes('dir="rtl"') && ar.includes('ABCD2345'));
assert.match(ar, /1,140\.00/, 'subtotal = 990 + 2 x 75');
assert.match(ar, /-60\.00/); assert.match(ar, /1,130\.00 EGP/); assert.ok(ar.includes('الدفع عند الاستلام') && ar.includes('2026-12-20'));
assert.ok(!/[٠-٩]/.test(ar), 'digits stay 0-9');
const en = invoiceHtml({ ...order, status: 'paid', method: 'stripe', discount: 0, shipping: 0, coupon: null, currency: 'bad' }, { store: 'Shop', ar: false });
assert.ok(en.includes('Paid · stripe') && en.includes('dir="ltr"') && !en.includes('Discount') && !en.includes('Delivery') && en.includes(' EGP'));
console.log('Invoice cases passed');
