import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { parseSubPlans, subPlanFor, validItems } from '../lib/paymobPlans';
import { verifySubscription } from '../lib/paymobBilling';

const map = parseSubPlans('start:11, pro:12,business:13,wa:14,bogus:9,pack:5,pro2:x');
assert.deepEqual(map, { start: 11, pro: 12, business: 13, wa: 14 }, 'only known plans with whole ids');

assert.deepEqual(validItems([{ plan: 'start' }]), [{ plan: 'start', months: 1 }]);
assert.deepEqual(validItems([{ plan: 'pro', months: 12 }, { plan: 'wa' }]), [{ plan: 'pro', months: 12 }, { plan: 'wa', months: 1 }]);
assert.deepEqual(validItems([{ plan: 'pack', stars: 3000 }]), [{ plan: 'pack', months: 1, stars: 3000 }]);
assert.equal(validItems([{ plan: 'pack' }]), null, 'a pack needs its stars');
assert.equal(validItems([{ plan: 'start', months: 3 }]), null, 'monthly or yearly only');
assert.equal(validItems([{ plan: 'start' }, { plan: 'pro' }]), null, 'two main plans');
assert.equal(validItems([{ plan: 'pack', stars: 1000 }, { plan: 'wa' }]), null, 'a pack goes alone');
assert.equal(validItems([{ plan: 'domain' }]), null, 'a domain stays on transfer');
assert.equal(validItems([]), null);

assert.equal(subPlanFor([{ plan: 'start', months: 1 }], null, map), 11, 'a monthly plan alone renews');
assert.equal(subPlanFor([{ plan: 'wa', months: 1 }], '', map), 14);
assert.equal(subPlanFor([{ plan: 'start', months: 1 }], 'SAVE10', map), null, 'a discount code makes it one-off');
assert.equal(subPlanFor([{ plan: 'start', months: 12 }], null, map), null, 'a year is one-off');
assert.equal(subPlanFor([{ plan: 'pro', months: 1 }, { plan: 'wa', months: 1 }], null, map), null, 'two items are one-off');
assert.equal(subPlanFor([{ plan: 'pack', months: 1, stars: 1000 }], null, map), null);
assert.equal(subPlanFor([{ plan: 'pro', months: 1 }], null, {}), null, 'no plan id, no renewal');

const secret = 'hmac-secret';
const sign = (trigger: string, id: number) => createHmac('sha512', secret).update(`${trigger}for${id}`).digest('hex');
const ev = { trigger_type: 'Successful Transaction', subscription_data: { id: 1264 }, hmac: sign('Successful Transaction', 1264) };
assert.equal(verifySubscription(ev, secret), true);
assert.equal(verifySubscription({ ...ev, hmac: ev.hmac.toUpperCase() }, secret), true, 'hex case does not matter');
assert.equal(verifySubscription({ ...ev, subscription_data: { id: 1265 } }, secret), false, 'another subscription');
assert.equal(verifySubscription({ ...ev, trigger_type: 'canceled' }, secret), false, 'another trigger');
assert.equal(verifySubscription(ev, ''), false, 'no secret, no trust');
assert.equal(verifySubscription({ ...ev, hmac: undefined }, secret), false);
console.log('paymob billing ok');
