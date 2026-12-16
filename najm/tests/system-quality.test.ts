import assert from 'node:assert/strict';
import { compareSystemQuality, inspectSystemQuality } from '../lib/systemQuality';

const good = `<!doctype html><meta name="viewport" content="width=device-width">
<style>@media (max-width:640px){main{display:block}}</style>
<header><nav><button>Orders</button></nav></header><main><h1>Delivery orders</h1>
<label>Lookup<input></label></main><script>
async function init(){ const orders = await najm.db.list('orders'); }
addEventListener('najm-ready', init); if (window.najmReady) init();
</script>`;
assert.deepEqual(inspectSystemQuality(good).failed, []);
const noDb = good.replace("await najm.db.list('orders')", '[]');
const regression = compareSystemQuality(good, noDb);
assert.deepEqual(regression.introduced, ['data-api']);
assert.deepEqual(regression.resolved, []);
assert.deepEqual(compareSystemQuality(noDb, good).resolved, ['data-api']);
assert.equal(compareSystemQuality(null, good).before, null);
const landing = '<html><h1>Marketing</h1><!-- <main><nav><button>Hidden</button></nav><script>najm.db.list()</script> --></html>';
assert(inspectSystemQuality(landing).failed.includes('workspace'));
assert(inspectSystemQuality(landing).failed.includes('data-api'));
assert(inspectSystemQuality(good.replace('<label>Lookup<input></label>', '<input>')).failed.includes('accessible'));
console.log('System static QA cases passed');
