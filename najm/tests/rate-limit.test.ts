import assert from 'node:assert/strict';
import { localHit, allowStrict } from '../lib/rateLimit';

async function main() {
  // The local limiter counts per key and window.
  const t0 = 1_000_000;
  assert.equal(localHit('a', 60, 2, t0), true);
  assert.equal(localHit('a', 60, 2, t0 + 1), true);
  assert.equal(localHit('a', 60, 2, t0 + 2), false, 'third hit in the window is refused');
  assert.equal(localHit('b', 60, 2, t0 + 2), true, 'another key has its own count');
  assert.equal(localHit('a', 60, 2, t0 + 61_000), true, 'a new window starts after the old one ends');
  assert.equal(localHit('zero', 60, 0, t0), false, 'a limit of zero never allows');

  // With the shared limiter unavailable (no secret), a sensitive operation is still limited, not opened.
  delete process.env.NAJM_CRON_SECRET;
  const err = console.error;
  let logged = 0;
  console.error = () => { logged += 1; };
  try {
    assert.equal(await allowStrict('strict:x', 600, 2), true);
    assert.equal(await allowStrict('strict:x', 600, 2), true);
    assert.equal(await allowStrict('strict:x', 600, 2), false, 'strict limiter must not fail open');
  } finally {
    console.error = err;
  }
  assert.equal(logged, 3, 'every fallback is logged');
  console.log('Rate limiter cases passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
