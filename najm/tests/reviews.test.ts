import assert from 'node:assert/strict';
import { cleanReview, readReviews, reviewSummary } from '../lib/reviews';

// a visitor's review is cleaned; the key matches the product whatever the spacing or digits
{
  const r = cleanReview({ product: ' عباية  سوداء ', name: ' سارة ', rating: '5', body: 'ممتازة\nجداً', ref: 'ord_123456' });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.review.key, 'عباية سوداء'); assert.equal(r.review.product, 'عباية سوداء'); assert.equal(r.review.name, 'سارة');
    assert.equal(r.review.rating, 5); assert.equal(r.review.body, 'ممتازة جداً'); assert.equal(r.review.ref, 'ord_123456');
  }
}
// what is refused
{
  const e = (o: unknown) => { const r = cleanReview(o); return r.ok ? 'ok' : r.error; };
  assert.equal(e(null), 'PRODUCT');
  assert.equal(e({ product: 'A', rating: 5 }), 'NAME');
  assert.equal(e({ product: 'A', name: 'x', rating: 0 }), 'RATING');
  assert.equal(e({ product: 'A', name: 'x', rating: 6 }), 'RATING');
  assert.equal(e({ product: 'A', name: 'x', rating: 'abc' }), 'RATING');
  assert.equal(e({ product: 'A', name: 'x', rating: 4, body: 'visit https://spam.example now' }), 'LINK');
  assert.equal(e({ product: 'A', name: 'www.spam.example', rating: 4 }), 'LINK');
  assert.equal(e({ product: 'A', name: 'x', rating: 4.4 }), 'ok');
}
// limits and a bad order reference
{
  const r = cleanReview({ product: 'A', name: 'n'.repeat(200), rating: 3, body: 'b'.repeat(2000), ref: 'x y<script>' });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.review.name.length, 60); assert.equal(r.review.body.length, 800); assert.equal(r.review.ref, ''); }
}
// the public list is read defensively and summed per product
{
  const rows = readReviews([
    { key: 'Hoodie', product: 'Hoodie', name: 'A', rating: 5, body: 'good', verified: true, at: '2026-12-20T10:00:00Z' },
    { key: 'hoodie', product: 'Hoodie', name: 'B', rating: 4, body: '', verified: 'yes', at: '2026-12-19' },
    { key: 'cap', product: 'Cap', name: 'C', rating: 2 },
    { key: '', rating: 5 }, { key: 'x', rating: 9 }, null, 'junk',
  ]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].verified, true); assert.equal(rows[1].verified, false); assert.equal(rows[0].at, '2026-12-20');
  assert.deepEqual(reviewSummary(rows), { hoodie: { count: 2, avg: 4.5 }, cap: { count: 1, avg: 2 } });
  assert.deepEqual(readReviews({}), []); assert.deepEqual(reviewSummary([]), {});
}
console.log('reviews.test.ts passed');
