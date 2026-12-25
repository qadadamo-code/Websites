import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// A published site lives on its own origin. The middleware serves only the listed /api paths there and redirects
// the rest to the app, which a visitor's browser then blocks. So every path the site runtime calls must be listed.
const mw = readFileSync(join(__dirname, '../middleware.ts'), 'utf8');
const m = mw.match(/const SITE_PATH = (\/.+\/);/);
assert.ok(m, 'SITE_PATH found in middleware.ts');
const SITE_PATH = new RegExp(m![1].slice(1, -1));
const rt = readFileSync(join(__dirname, '../public/najm-runtime.js'), 'utf8');
const called = [...new Set([...rt.matchAll(/(?:post|fetch)\('(\/api\/[a-z-]+)/g)].map((x) => x[1]))];
assert.ok(called.length >= 6, 'runtime calls found');
for (const p of called) assert.ok(SITE_PATH.test(p) && SITE_PATH.test(p + '/demo'), `${p} is served on the sites origin`);
for (const p of ['/api/store', '/api/generate', '/api/account', '/api/trackx', '/dashboard']) assert.ok(!SITE_PATH.test(p), `${p} stays on the app`);
console.log('Site paths cases passed');
