import assert from 'node:assert/strict';
import { cleanExpense, expensesSince, EXPENSE_KINDS } from '../lib/expenses';
import { permsOf, memberHome } from '../lib/memberHome';

// expenses (v107)
const ok = cleanExpense({ spent_on: '2026-12-26', category: 'ads', amount: '٥٠٠', note: '  حملة   الشتاء ' });
assert.deepEqual(ok, { ok: true, row: { spent_on: '2026-12-26', category: 'ads', amount: 500, note: 'حملة الشتاء' } }, 'Arabic digits and extra spaces');
assert.deepEqual(cleanExpense({ spent_on: '2026-12-26', category: 'ads', amount: 0 }), { ok: false, error: 'AMOUNT' });
assert.deepEqual(cleanExpense({ spent_on: '26/12/2026', category: 'ads', amount: 5 }), { ok: false, error: 'DATE' });
assert.deepEqual(cleanExpense({ spent_on: '2026-12-26', category: '  ', amount: 5 }), { ok: false, error: 'KIND' });
assert.equal(expensesSince([{ spent_on: '2026-11-30', amount: 100 }, { spent_on: '2026-12-01', amount: '250.5' }, { spent_on: '2026-12-20', amount: 49.5 }], '2026-12-01'), 300, 'only the period counts');
assert.ok(EXPENSE_KINDS.length >= 5);

// store roles (v107)
assert.deepEqual(permsOf('store'), ['store']);
assert.deepEqual(permsOf('accountant'), ['finance']);
assert.deepEqual(permsOf('custom', ['finance', 'orders', 'bogus']), ['orders', 'finance'], 'unknown permissions are dropped, order is fixed');
assert.equal(memberHome('p1', 'store'), '/p/p1/store');
assert.equal(memberHome('p1', 'accountant'), '/p/p1/store');
assert.equal(memberHome('p1', 'custom', ['orders', 'finance']), '/p/p1/orders', 'orders still come first');
assert.equal(memberHome('p1', 'orders'), '/p/p1/orders', 'existing roles land where they did');
console.log('expenses and store roles ok');
