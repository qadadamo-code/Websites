#!/usr/bin/env node
// Najm load test (no packages): sends read-only requests to public pages at a set concurrency for a set time,
// then prints requests per second, error rate and latency percentiles per path.
//
//   node scripts/loadtest.mjs --base https://<preview-url> --c 20 --s 30
//   node scripts/loadtest.mjs --base https://<preview-url> --paths /,/templates,/help,/pricing --c 50 --s 60
//
// It never posts, signs in, builds or pays. It refuses the production domains unless --production is given,
// because load on production is felt by real customers; run it on a preview deployment first.
// Rate-limited API routes are left out on purpose: they answer 429 under load by design.

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => {
  if (x.startsWith('--')) a.push([x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return a;
}, []));
const base = String(args.base || '').replace(/\/$/, '');
if (!/^https:\/\//.test(base)) { console.error('Give --base https://<deployment>'); process.exit(1); }
const PROD = /(^|\.)(asknajm\.com|najmbot\.com|najm\.theplanetco\.com|najm-six\.vercel\.app)$/i;
if (PROD.test(new URL(base).hostname) && args.production !== 'true') { console.error('This is a production domain. Use a preview URL, or add --production on purpose.'); process.exit(1); }
const paths = String(args.paths || '/,/templates,/help,/pricing,/features').split(',').map((p) => p.trim()).filter(Boolean);
const conc = Math.min(Math.max(Number(args.c) || 10, 1), 500);
const secs = Math.min(Math.max(Number(args.s) || 20, 5), 600);
const headers = args.cookie ? { cookie: String(args.cookie) } : {};

const stats = Object.fromEntries(paths.map((p) => [p, { ok: 0, err: 0, codes: {}, ms: [] }]));
const end = Date.now() + secs * 1000;
let n = 0;
async function worker(id) {
  while (Date.now() < end) {
    const p = paths[(n++ + id) % paths.length], st = stats[p], t0 = performance.now();
    try {
      const r = await fetch(base + p, { headers, redirect: 'manual', signal: AbortSignal.timeout(30000) });
      await r.arrayBuffer();
      st.codes[r.status] = (st.codes[r.status] || 0) + 1;
      if (r.status < 400) st.ok++; else st.err++;
    } catch (e) { st.err++; st.codes[e.name || 'error'] = (st.codes[e.name || 'error'] || 0) + 1; }
    st.ms.push(performance.now() - t0);
  }
}
const pct = (a, q) => (a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0);
console.log(`Load test: ${base} · ${conc} at a time · ${secs}s · ${paths.length} paths`);
const t0 = Date.now();
await Promise.all(Array.from({ length: conc }, (_, i) => worker(i)));
const took = (Date.now() - t0) / 1000;
let all = 0, bad = 0;
console.log('\npath'.padEnd(22) + 'req'.padStart(7) + 'err%'.padStart(7) + 'p50'.padStart(8) + 'p95'.padStart(8) + 'p99'.padStart(8) + '  codes');
for (const [p, st] of Object.entries(stats)) {
  st.ms.sort((a, b) => a - b); const tot = st.ok + st.err; all += tot; bad += st.err;
  console.log(p.padEnd(21) + String(tot).padStart(7) + (tot ? ((st.err / tot) * 100).toFixed(1) : '0').padStart(7) + pct(st.ms, 0.5).toFixed(0).padStart(8) + pct(st.ms, 0.95).toFixed(0).padStart(8) + pct(st.ms, 0.99).toFixed(0).padStart(8) + '  ' + JSON.stringify(st.codes));
}
console.log(`\nTotal ${all} requests in ${took.toFixed(1)}s = ${(all / took).toFixed(1)} req/s · errors ${all ? ((bad / all) * 100).toFixed(2) : 0}%`);
