import assert from 'node:assert/strict';
import { splitName, variantName, groupBlocks, nextVariant } from '../lib/blockVariants';

assert.deepEqual(splitName('Hero / Dark'), { base: 'Hero', variant: 'Dark' });
assert.deepEqual(splitName('  قسم   البطل  '), { base: 'قسم البطل', variant: '' });
assert.deepEqual(splitName('A / B / C'), { base: 'A', variant: 'B / C' });
assert.deepEqual(splitName('24/7 support'), { base: '24/7 support', variant: '' }, 'a slash without spaces is part of the name');
assert.equal(variantName('Hero', 'Dark'), 'Hero / Dark'); assert.equal(variantName('Hero'), 'Hero'); assert.equal(variantName('', ''), 'section');
assert.equal(variantName('A / B', 'C / D'), 'A B / C D', 'a typed separator cannot create a third level');
assert.ok(variantName('x'.repeat(300), 'y'.repeat(300)).length <= 120);
// round trip
assert.deepEqual(splitName(variantName('الأسعار', 'ثلاث باقات')), { base: 'الأسعار', variant: 'ثلاث باقات' });

// grouping: newest component first, variants oldest first, names compared without case
const g = groupBlocks([{ id: 5, name: 'hero / Light' }, { id: 4, name: 'Pricing' }, { id: 3, name: 'Hero / Dark' }, { id: 1, name: 'Hero' }]);
assert.deepEqual(g.map((c) => [c.base, c.variants.map((v) => v.label + '#' + v.block.id)]), [['hero', ['#1', 'Dark#3', 'Light#5']], ['Pricing', ['#4']]]);
assert.deepEqual(groupBlocks([]), []);

// a second save never reuses a label
assert.equal(nextVariant(['', 'Dark'], 'Light', false), 'Light');
assert.equal(nextVariant(['', 'Dark'], 'dark', false), 'dark 2');
assert.equal(nextVariant([''], '', true), 'نسخة 2');
assert.equal(nextVariant(['', 'نسخة 2'], '', true), 'نسخة 3');
console.log('Block variants cases passed');
