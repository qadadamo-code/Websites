import { normName } from '@/lib/paymob';

// Product reviews (schema v91). A visitor's review waits for the owner's approval before the site shows it.

export type ReviewIn = { key: string; product: string; name: string; rating: number; body: string; ref: string };
export type ReviewOut = { key: string; product: string; name: string; rating: number; body: string; verified: boolean; at: string };

const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** What a visitor sent, cleaned. Links are refused so the review box is no use to spammers. */
export function cleanReview(raw: unknown): { ok: true; review: ReviewIn } | { ok: false; error: 'PRODUCT' | 'NAME' | 'RATING' | 'LINK' } {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const product = text(o.product, 120); const key = normName(product).slice(0, 160);
  if (!key) return { ok: false, error: 'PRODUCT' };
  const name = text(o.name, 60);
  if (!name) return { ok: false, error: 'NAME' };
  const rating = Math.round(Number(o.rating));
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) return { ok: false, error: 'RATING' };
  const body = text(o.body, 800);
  if (/(https?:\/\/|www\.)\S/i.test(body + ' ' + name)) return { ok: false, error: 'LINK' };
  const ref = /^[a-z0-9_-]{6,40}$/i.test(String(o.ref ?? '')) ? String(o.ref) : '';
  return { ok: true, review: { key, product, name, rating, body, ref } };
}

/** What the public function returned, read defensively. */
export function readReviews(raw: unknown): ReviewOut[] {
  if (!Array.isArray(raw)) return [];
  const out: ReviewOut[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>; const rating = Number(o.rating); const key = normName(String(o.key ?? ''));
    if (!key || !(rating >= 1 && rating <= 5)) continue;
    out.push({ key, product: text(o.product, 120), name: text(o.name, 60), rating: Math.round(rating), body: text(o.body, 800), verified: o.verified === true, at: String(o.at ?? '').slice(0, 10) });
  }
  return out;
}

/** Count and average per product, one decimal. */
export function reviewSummary(rows: ReviewOut[]): Record<string, { count: number; avg: number }> {
  const s: Record<string, { count: number; sum: number }> = {};
  for (const r of rows) { const x = (s[r.key] ||= { count: 0, sum: 0 }); x.count++; x.sum += r.rating; }
  const out: Record<string, { count: number; avg: number }> = {};
  for (const k in s) out[k] = { count: s[k].count, avg: Math.round((s[k].sum / s[k].count) * 10) / 10 };
  return out;
}
