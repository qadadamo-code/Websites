import assert from 'node:assert/strict';
import { systemEditEvidence, systemPlanSteps } from '../lib/systemEditEvidence';
const doc = '<html><head><style>main{padding:16px}</style></head><body><main><h1>النظام</h1></main><script>const active = 1;</script></body></html>';
assert.deepEqual(systemEditEvidence(doc, doc.replace('<main>', '<!-- Model says complete --><main>')), { markup: false, style: false, logic: false, changed: false });
assert.deepEqual(systemEditEvidence(doc, doc.replace('16px','24px')), { markup: false, style: true, logic: false, changed: true });
assert.deepEqual(systemEditEvidence(doc, doc.replace('active = 1','active = 2')), { markup: false, style: false, logic: true, changed: true });
assert.deepEqual(systemEditEvidence(doc, doc.replace('النظام','لوحة التوزيع')), { markup: true, style: false, logic: false, changed: true });
assert.equal(systemEditEvidence('<pre>a b</pre>', '<pre>a  b</pre>').changed, true);
assert.match(systemPlanSteps(true)[0], /النسخة الحالية/);
console.log('System edit evidence and prebuild plan passed');

