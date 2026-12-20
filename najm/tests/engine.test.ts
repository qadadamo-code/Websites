import assert from 'node:assert/strict';
import { SPEC_VERSION, validateSpec, ENGINE_IDS, type ProjectSpec } from '../lib/engine/contracts';
import { ENGINES, CAPABILITIES, capLevel, unsupported } from '../lib/engine/registry';
import { routeEngine } from '../lib/engine/router';
import { legacySpec, legacyRoute } from '../lib/engine/legacy';

// Router: decided by the stored project only.
for (const kind of ['website', 'landing', 'menu', 'booking', '']) {
  const r = routeEngine({ kind });
  assert.equal(r.target, 'FAST', kind); assert.equal(r.serving, 'FAST'); assert.equal(r.degraded, false);
}
const store = routeEngine({ kind: 'store' });
assert.equal(store.target, 'COMMERCE'); assert.equal(store.serving, 'COMMERCE'); assert.equal(store.degraded, false);
assert.equal(routeEngine({ kind: 'website', sells: true }).target, 'COMMERCE', 'a site that takes orders belongs to commerce');
for (const kind of ['system', 'app']) {
  const r = routeEngine({ kind });
  assert.equal(r.target, 'FULL_STACK'); assert.equal(r.serving, 'FAST', 'the planned engine has no build path');
  assert.equal(r.degraded, true, 'and the gap is reported, never silent');
}
// A recorded engine is never changed by the kind or by what the page contains.
assert.equal(routeEngine({ kind: 'store', recorded: 'FAST', sells: true }).target, 'FAST');
assert.equal(routeEngine({ kind: 'website', recorded: 'COMMERCE' }).target, 'COMMERCE');
assert.ok(routeEngine({ kind: 'system' }).reason.length > 5);

// Registry: every capability states a level for every engine, ids are unique, and a planned engine enforces nothing.
assert.equal(new Set(CAPABILITIES.map((c) => c.id)).size, CAPABILITIES.length);
for (const c of CAPABILITIES) for (const e of ENGINE_IDS) assert.ok(['enforced', 'available', 'prompt', 'missing'].includes(c.level[e]), c.id);
assert.equal(ENGINES.FULL_STACK.state, 'planned');
assert.ok(CAPABILITIES.every((c) => c.level.FULL_STACK === 'missing'), 'nothing is claimed for an engine that is not built');
assert.equal(capLevel('FAST', 'commerce.price_server'), 'missing');
assert.equal(capLevel('COMMERCE', 'commerce.price_server'), 'enforced');
assert.equal(capLevel('FAST', 'no.such.capability'), 'missing');
assert.deepEqual(unsupported('COMMERCE', ['commerce.cod', 'commerce.refunds', 'made.up']), ['commerce.refunds', 'made.up']);

// Legacy adapter: an old project gets a valid spec with safe defaults, from the stored page only.
const empty = legacySpec({ id: 'p1' });
assert.equal(empty.kind, 'website'); assert.equal(empty.specVersion, SPEC_VERSION); assert.deepEqual(empty.pages, []);
assert.deepEqual(validateSpec(empty), []);
const sysHtml = `<!doctype html><html lang="ar" dir="rtl"><head><title>عيادة</title></head><body><main id="app"></main><section id="patients"></section>
<script>najm.db.list('patients'); najm.db.add("visits", {}); najm.db.list('patients'); najm.db.me();</script></body></html>`;
const sys = legacySpec({ id: 'p2', kind: 'system', name: 'عيادة', html: sysHtml });
assert.deepEqual(sys.collections.map((c) => c.name), ['patients', 'visits']);
assert.ok(sys.capabilities.includes('records.store') && sys.capabilities.includes('records.members'));
assert.deepEqual(sys.pages[0].sections, ['app', 'patients']);
assert.deepEqual(validateSpec(sys), []);
const sysRoute = legacyRoute({ id: 'p2', kind: 'system', html: sysHtml });
assert.equal(sysRoute.serving, 'FAST'); assert.equal(sysRoute.degraded, true); assert.deepEqual(sysRoute.gaps, []);
const shop = legacyRoute({ id: 'p3', kind: 'website', html: '<html lang="en"><body><form></form><script>najm.pay.checkout(items)</script></body></html>' });
assert.equal(shop.target, 'COMMERCE'); assert.deepEqual(shop.gaps, ['forms.whatsapp'], 'a form that only the prompt promises is reported as a gap');
assert.deepEqual(legacySpec({ id: 'p3', html: '<html lang="en"><body data-lang="en"></body></html>' }).languages, ['en', 'ar']);

// Spec validation catches the mistakes a planner can make.
const base: ProjectSpec = { ...sys, pages: [{ id: 'home', path: '/', title: '', sections: [] }] };
const problems = (s: ProjectSpec) => validateSpec(s).map((x) => x.path);
assert.ok(problems({ ...base, specVersion: 99 }).includes('specVersion'));
assert.ok(problems({ ...base, kind: 'spaceship' }).includes('kind'));
assert.ok(problems({ ...base, languages: [] }).includes('languages'));
assert.ok(problems({ ...base, pages: [...base.pages, { id: 'home', path: 'x', title: '', sections: [] }] }).includes('pages[1].id'));
assert.ok(problems({ ...base, collections: [{ name: 'Bad Name', fields: [] }] }).includes('collections[0].name'));
assert.ok(problems({ ...base, collections: [{ name: 'orders', fields: [{ name: 'customer_id', type: 'link', link: 'customers' }] }] }).includes('collections[0].fields[0].link'));
assert.deepEqual(validateSpec({ ...base, collections: [{ name: 'orders', fields: [{ name: 'customer_id', type: 'link', link: 'customers' }] }, { name: 'customers', fields: [] }] }), []);
assert.ok(problems({ ...base, requirements: [{ id: 'R1', text: 'x', status: 'done' }] }).includes('requirements[0].evidence'), 'done needs evidence');
assert.ok(problems({ ...base, roles: [{ id: 'a', name: 'A', can: [] }, { id: 'a', name: 'B', can: [] }] }).includes('roles[1].id'));

console.log(`Engine foundation cases passed (${CAPABILITIES.length} capabilities, spec v${SPEC_VERSION})`);
