import assert from 'node:assert/strict';
import { okBranch, localAssets, inlineAssets } from '../lib/branchPreview';

for (const b of ['main', 'feature/new-hero', 'release-1.2', 'claude/x_y']) assert.ok(okBranch(b), b);
for (const b of ['', '../main', 'a..b', 'a//b', 'a b', 'main?x=1', 'x'.repeat(121), 'main/', 'main.', '-x', 'a#b', 'a%2e']) assert.ok(!okBranch(b), b);

const page = '<html><head><link rel="stylesheet" href="css/site.css?v=2"><link rel="stylesheet" href="https://fonts.example/x.css"><link rel="icon" href="fav.css"></head><body><script src="./app.js"></script><script src="//cdn.example/a.js"></script><script type="module" src="js/m.js"></script><script src="../up.js"></script></body></html>';
assert.deepEqual(localAssets(page), ['css/site.css', 'app.js', 'js/m.js'], 'only the branch own files, never outside addresses or parent folders');
assert.equal(localAssets('<p>no files</p>').length, 0);
assert.ok(localAssets(Array.from({ length: 20 }, (_, i) => `<script src="a${i}.js"></script>`).join('')).length === 8);

const out = inlineAssets(page, { 'css/site.css': 'body{color:red}</style><b>', 'app.js': 'var a="</script>";', 'js/m.js': 'export {}' });
assert.ok(out.includes('<style data-from="css/site.css">body{color:red}<\\/style><b></style>'), 'a style cannot close its own tag');
assert.ok(out.includes('<script data-from="app.js">var a="<\\/script>";</script>'), 'a script cannot close its own tag');
assert.ok(out.includes('<script type="module" data-from="js/m.js">export {}</script>'));
assert.ok(out.includes('href="https://fonts.example/x.css"') && out.includes('src="//cdn.example/a.js"') && out.includes('src="../up.js"') && out.includes('href="fav.css"'), 'everything else is left as it was');
assert.equal(inlineAssets(page, {}), page, 'a file that was not read keeps its tag');
assert.equal(inlineAssets('<script src="constructor.js"></script>', {}), '<script src="constructor.js"></script>');
console.log('Branch preview cases passed');
