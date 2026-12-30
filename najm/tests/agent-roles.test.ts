import assert from 'node:assert/strict';
import { packRole, unpackRole, latestReports, cleanAgentInput, AGENT_ROLES, ROLE_INFO, needsExtra } from '../lib/agentsCore';

// new roles are stored as 'custom' with a marker and come back intact
const p = packRole('finance', 'ركّز على المصروفات');
assert.equal(p.role, 'custom');
assert.ok(p.instructions.startsWith('#role:finance\n'));
assert.deepEqual(unpackRole(p.role, p.instructions), { role: 'finance', instructions: 'ركّز على المصروفات' });
// old roles are untouched, and a stale marker is dropped when the role changes back
assert.deepEqual(packRole('orders', 'x'), { role: 'orders', instructions: 'x' });
assert.deepEqual(packRole('insights', p.instructions), { role: 'insights', instructions: 'ركّز على المصروفات' });
// packing twice does not stack markers, and the limit holds
assert.equal(packRole('people', packRole('people', 'a').instructions).instructions, '#role:people\na');
assert.ok(packRole('finance', 'ب'.repeat(2000)).instructions.length <= 2000);
// a plain custom agent stays custom; an unknown marker or a marker on another role is ignored
assert.equal(unpackRole('custom', 'افعل كذا').role, 'custom');
assert.equal(unpackRole('custom', '#role:admin\nx').role, 'custom');
assert.equal(unpackRole('orders', '#role:finance\nx').role, 'orders');
assert.equal(unpackRole('nonsense', '').role, 'custom');
assert.equal(cleanAgentInput({ role: 'people', name: 'n' }).role, 'people');
for (const r of AGENT_ROLES) assert.ok(ROLE_INFO[r].job.length > 20 && ROLE_INFO[r].ar);
assert.ok(needsExtra('finance') && needsExtra('people') && !needsExtra('orders'));
// no role is given a person's name
assert.ok(!/ثريا|زهرة|شهاب|سهى|سهيل/.test(JSON.stringify(ROLE_INFO)));

// the meeting takes each agent's newest finished report only
const reps = latestReports(
  [{ id: 1, name: 'المالية', role: 'finance' }, { id: 2, name: 'الطلبات', role: 'orders' }, { id: 3, name: 'جديد', role: 'people' }],
  [{ agent_id: 1, at: '2026-12-01T10:00:00Z', status: 'ok', summary: 'قديم' }, { agent_id: 1, at: '2026-12-20T10:00:00Z', status: 'ok', summary: 'حديث' },
   { agent_id: 2, at: '2026-12-21T10:00:00Z', status: 'error', summary: 'فشل' }, { agent_id: 2, at: '2026-12-19T10:00:00Z', status: 'ok', summary: 'طلبات' }]);
assert.deepEqual(reps.map((r) => r.summary), ['حديث', 'طلبات']);
console.log('Agent roles and meeting cases passed');
