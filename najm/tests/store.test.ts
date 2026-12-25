import assert from 'node:assert/strict';
import { quote, couponProblem, cleanZones, type Coupon, type StoreCfg } from '../lib/store';

const now = Date.parse('2026-12-20T10:00:00Z');
const store: StoreCfg = { cod: true, tax_rate: 14, tax_included: false, min_order: 100, zones: [{ name: 'القاهرة', fee: 50, free_over: 500 }, { name: 'الجيزة', fee: 60 }] };
const items = [{ price: 120, qty: 2 }, { price: 59.99, qty: 1 }];
const c = (o: Partial<NonNullable<Coupon>>): Coupon => ({ id: 1, code: 'SAVE10', kind: 'percent', value: 10, min_total: 0, max_uses: null, used: 0, once_per_phone: false, starts_at: null, ends_at: null, enabled: true, ...o });

// Plain order: subtotal, delivery by zone, tax added on top.
const q = quote(items, store, null, '', 'القاهرة', now);
assert.equal(q.subtotal, 299.99); assert.equal(q.discount, 0); assert.equal(q.shipping, 50);
assert.equal(q.tax, 42); assert.equal(q.total, 391.99); assert.equal(q.error, null);

// Tax already inside the prices is reported but not added again.
const inc = quote(items, { ...store!, tax_included: true }, null, '', 'القاهرة', now);
assert.equal(inc.total, 349.99); assert.equal(inc.tax, 36.84);

// Coupons: percent, fixed never below zero, free delivery.
const p = quote(items, store, c({}), 'SAVE10', 'القاهرة', now);
assert.equal(p.discount, 30); assert.equal(p.coupon, 'SAVE10'); assert.equal(p.total, r(269.99 + 50 + 37.8));
assert.equal(quote(items, store, c({ kind: 'percent', value: 250 }), 'X', 'القاهرة', now).discount, 299.99, 'never more than the whole order');
assert.equal(quote(items, store, c({ kind: 'fixed', value: 1000 }), 'X', 'القاهرة', now).discount, 299.99);
assert.equal(quote(items, store, c({ kind: 'shipping' }), 'X', 'الجيزة', now).shipping, 0);

// A coupon that may not be used gives no discount and says why.
assert.equal(couponProblem(c({ enabled: false }), 300, now), 'INVALID');
assert.equal(couponProblem(c({ starts_at: '2027-01-01T00:00:00Z' }), 300, now), 'NOT_STARTED');
assert.equal(couponProblem(c({ ends_at: '2026-12-01T00:00:00Z' }), 300, now), 'EXPIRED');
assert.equal(couponProblem(c({ max_uses: 5, used: 5 }), 300, now), 'USED_UP');
assert.equal(couponProblem(c({ min_total: 500 }), 300, now), 'MIN_TOTAL');
const bad = quote(items, store, c({ ends_at: '2026-12-01T00:00:00Z' }), 'SAVE10', 'القاهرة', now);
assert.equal(bad.discount, 0); assert.equal(bad.couponError, 'EXPIRED'); assert.equal(bad.coupon, null);
assert.equal(quote(items, store, null, 'NOPE', 'القاهرة', now).couponError, 'INVALID', 'a code that does not exist');

// Delivery: unknown zone is an error, free delivery over the zone's limit counts the amount after discount.
assert.equal(quote(items, store, null, '', 'المريخ', now).error, 'ZONE');
assert.equal(quote([{ price: 520, qty: 1 }], store, null, '', 'القاهرة', now).shipping, 0);
assert.equal(quote([{ price: 520, qty: 1 }], store, c({}), 'SAVE10', 'القاهرة', now).shipping, 50, '468 after discount is under the 500 limit');

// Minimum order, and a store with no settings at all.
assert.equal(quote([{ price: 40, qty: 2 }], store, null, '', 'القاهرة', now).error, 'MIN');
const bare = quote(items, null, null, '', '', now);
assert.equal(bare.total, 299.99); assert.equal(bare.shipping, 0); assert.equal(bare.tax, 0); assert.equal(bare.error, null);

// Zone settings typed by an owner are cleaned.
assert.deepEqual(cleanZones([{ name: '  وسط   البلد ', fee: '30' }, { name: '', fee: 5 }, { name: 'x', fee: -1 }, { name: 'y', fee: 10, free_over: 0 }, 'junk']),
  [{ name: 'وسط البلد', fee: 30, free_over: null }, { name: 'y', fee: 10, free_over: null }]);

function r(n: number) { return Math.round(n * 100) / 100; }
console.log('Store amounts cases passed');
