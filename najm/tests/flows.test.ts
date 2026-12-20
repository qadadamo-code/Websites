import assert from 'node:assert/strict';
import { cleanFlow, matches, fill, getField, type Leaf, type Branch } from '../lib/flows';

// The automation rules that need no server: what the editor or the AI may save, conditions, text filling, and the
// "repeat for each item" step with its limits.
const base = (actions: unknown[], trigger: unknown = { type: 'order' }) => cleanFlow({ name: 'x', trigger, conditions: [], actions });

// repeat: one sending step per list item, capped; never an invoice, a report, a wait or another repeat inside it
{
  const f = base([{ type: 'repeat', field: 'items', max: 999, step: { type: 'notify', title: 'صنف', body: '{{item.name}} × {{item.qty}} ({{index}}/{{count}})' } }]);
  assert.ok(f); const r = f!.actions[0] as Extract<Leaf, { type: 'repeat' }>;
  assert.equal(r.type, 'repeat'); assert.equal(r.max, 20, 'capped at 20 rounds'); assert.equal(r.step.type, 'notify');
  assert.equal((base([{ type: 'repeat', field: 'items', step: { type: 'notify', title: 'a', body: 'b' } }])!.actions[0] as { max: number }).max, 10, 'default rounds');
  assert.equal(base([{ type: 'repeat', field: 'items', max: 3, step: { type: 'invoice', to: 'customer', body: '' } }]), null);
  assert.equal(base([{ type: 'repeat', field: 'items', max: 3, step: { type: 'report', period: 'day', via: 'notify' } }]), null);
  assert.equal(base([{ type: 'repeat', field: 'items', max: 3, step: { type: 'wait', minutes: 5 } }]), null);
  assert.equal(base([{ type: 'repeat', field: 'items', max: 3, step: { type: 'repeat', field: 'items', max: 3, step: { type: 'notify', title: 'a', body: 'b' } } }]), null, 'no repeat inside a repeat');
  assert.equal(base([{ type: 'repeat', field: 'items; drop', max: 3, step: { type: 'notify', title: 'a', body: 'b' } }]), null, 'field is a plain path');
}
// the per-item text is filled from the item
{
  const d = { site: 'متجري', items: [{ name: 'قميص', qty: 2 }, { name: 'كاب', qty: 1 }], total: 700, customer: { name: 'سارة' } };
  assert.equal(fill('{{item.name}} × {{item.qty}} ({{index}}/{{count}})', { ...d, item: d.items[1], index: 2, count: 2 }), 'كاب × 1 (2/2)');
  assert.equal(fill('طلب {{customer.name}}: {{items}} بإجمالي {{ total }} {{missing}}.', d), 'طلب سارة: 2 × قميص، 1 × كاب بإجمالي 700 .');
  assert.equal(fill('{{a}}', { a: 'x'.repeat(5000) }).length, 600, 'one value is capped');
  assert.equal(getField(d, 'customer.name'), 'سارة'); assert.equal(getField(d, 'customer.x.y'), undefined);
}
// conditions
{
  const d = { total: '750', city: 'Cairo', note: '', items: [1] };
  assert.ok(matches([{ field: 'total', op: 'gt', value: '500' }, { field: 'city', op: 'eq', value: 'cairo' }, { field: 'note', op: 'empty' }, { field: 'items', op: 'exists' }], d));
  assert.ok(!matches([{ field: 'total', op: 'lt', value: '500' }], d));
  assert.ok(!matches([{ field: 'city', op: 'gt', value: '5' }], d), 'text is never greater than a number');
  assert.ok(matches([{ field: 'city', op: 'contains', value: 'AIR' }, { field: 'city', op: 'neq', value: 'Giza' }], d));
  assert.ok(matches([], d));
}
// what is dropped or capped when saving
{
  assert.equal(cleanFlow({ trigger: { type: 'nope' }, actions: [{ type: 'notify', title: 'a', body: 'b' }] }), null);
  assert.equal(base([]), null); assert.equal(base([{ type: 'wait', minutes: 5 }]), null, 'a flow that sends nothing is refused');
  assert.equal(base([{ type: 'webhook', url: 'http://plain.example/x' }]), null, 'https only');
  assert.equal(base([{ type: 'record', collection: 'my_users', fields: {} }]), null, 'visitor account tables are closed');
  assert.equal(cleanFlow({ trigger: { type: 'record', collection: 'my_users' }, actions: [{ type: 'notify', title: 'a', body: 'b' }] }), null);
  // a schedule has no customer: the email goes to the owner, and there is no invoice
  const sch = base([{ type: 'email', to: 'customer', subject: 's', body: 'b' }, { type: 'invoice', to: 'customer', body: '' }], { type: 'schedule', weekday: 9 });
  assert.ok(sch); assert.equal(sch!.actions.length, 1); assert.equal((sch!.actions[0] as { to: string }).to, 'owner'); assert.equal(sch!.trigger.weekday, null);
  // limits: 8 top steps, 2 waits, 2 AI steps, a trailing wait is removed, waits are capped at 7 days
  const many = base(Array.from({ length: 20 }, () => ({ type: 'notify', title: 'a', body: 'b' })));
  assert.equal(many!.actions.length, 8);
  const w = base([{ type: 'notify', title: 'a', body: 'b' }, { type: 'wait', minutes: 999999 }, { type: 'wait', minutes: 5 }, { type: 'wait', minutes: 5 }, { type: 'notify', title: 'a', body: 'b' }, { type: 'wait', minutes: 5 }]);
  assert.deepEqual(w!.actions.map((a) => a.type), ['notify', 'wait', 'wait', 'notify']); assert.equal((w!.actions[1] as { minutes: number }).minutes, 7 * 24 * 60);
  const ai = base([{ type: 'ai', prompt: 'p', save: 'a' }, { type: 'ai', prompt: 'p', save: 'b' }, { type: 'ai', prompt: 'p', save: 'c' }, { type: 'ai', prompt: 'p', save: 'BAD NAME' }]);
  assert.equal(ai!.actions.length, 2);
  // a fork needs conditions and at least one step; a wait or an approval inside a fork is dropped
  assert.equal(base([{ type: 'branch', conditions: [], then: [{ type: 'notify', title: 'a', body: 'b' }], else: [] }]), null);
  const br = base([{ type: 'branch', conditions: [{ field: 'total', op: 'gt', value: '500' }], then: [{ type: 'wait', minutes: 5 }, { type: 'approve', title: 't' }, { type: 'notify', title: 'a', body: 'b' }], else: [{ type: 'repeat', field: 'items', max: 2, step: { type: 'whatsapp', body: '{{item.name}}' } }] }]);
  const b = br!.actions[0] as Branch; assert.deepEqual(b.then.map((x) => x.type), ['notify']); assert.deepEqual(b.else.map((x) => x.type), ['repeat']);
  // unknown keys never survive
  const k = base([{ type: 'notify', title: 'a', body: 'b', evil: 'x' }]); assert.deepEqual(Object.keys(k!.actions[0]).sort(), ['body', 'title', 'type']);
}
console.log('Flows cases passed');
