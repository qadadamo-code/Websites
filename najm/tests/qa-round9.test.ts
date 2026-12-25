// Round 9 (private review link): the reviewer bar must stay reachable by screen readers and the keyboard,
// and must stop showing the design once the link is cancelled.
import assert from 'node:assert';
import vm from 'node:vm';
import { REVIEW_BAR_JS, reviewBar } from '../lib/reviewBar';

new vm.Script(REVIEW_BAR_JS.replace('__T__', '"t"').replace('__U__', '"u"').replace('__K__', '"k"'));
assert.ok(!REVIEW_BAR_JS.includes("mode:'closed'"), 'the bar is not hidden inside a closed root');
for (const need of ["role:'toolbar'", "role:'dialog'", "'aria-labelledby':'nrv-t'", "'aria-live':'polite'", "role:'alertdialog'", "'aria-label':'اسمك (اختياري)'"]) assert.ok(REVIEW_BAR_JS.includes(need), need);
assert.ok(/if\(j===null\)\{expired\(\)/.test(REVIEW_BAR_JS), 'a cancelled link is noticed on read');
assert.ok(/NOT_FOUND'\)\{expired\(\)/.test(REVIEW_BAR_JS), 'a cancelled link is noticed on write');
const tag = reviewBar('</script><b>');
assert.ok(!tag.slice(8, -9).includes('</script>'), 'the token cannot close the script tag');
console.log('qa-round9 ok');
