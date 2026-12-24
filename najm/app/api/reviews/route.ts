import { sbAnon } from '@/lib/supabase/server';
import { allowStrict, visitorKey } from '@/lib/rateLimit';
import { cleanReview, readReviews, reviewSummary } from '@/lib/reviews';

export const dynamic = 'force-dynamic';

/** GET ?slug=: the approved reviews of a published store, with a count and average per product. */
export async function GET(req: Request) {
  const slug = (new URL(req.url).searchParams.get('slug') || '').toLowerCase().slice(0, 80);
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const { data, error } = await sbAnon().rpc('najm_reviews_public', { p_slug: slug });
  if (error) return Response.json({ reviews: [], summary: {} }, { headers: { 'cache-control': 'no-store' } });
  const reviews = readReviews(data);
  return Response.json({ reviews, summary: reviewSummary(reviews) }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=15' } });
}

/** POST {slug, product, name, rating, body, ref?}: a visitor's review. It is saved as waiting; the owner approves it. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const slug = String(b?.slug || '').toLowerCase();
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  if (!(await allowStrict('review:' + visitorKey(req), 3600, 6))) return Response.json({ error: 'RATE' }, { status: 429 });
  const c = cleanReview(b);
  if (!c.ok) return Response.json({ error: c.error }, { status: 400 });
  const r = c.review;
  const { data, error } = await sbAnon().rpc('najm_review_add', { p_slug: slug, p_key: r.key, p_product: r.product, p_name: r.name, p_rating: r.rating, p_body: r.body, p_ref: r.ref });
  if (error) return Response.json({ error: 'NOT_READY' }, { status: 503 });
  if (data === 'ok') return Response.json({ ok: true, waiting: true });
  return Response.json({ error: data === 'twice' ? 'TWICE' : data === 'limit' ? 'LIMIT' : data === 'off' ? 'NOT_FOUND' : 'BAD_INPUT' }, { status: data === 'off' ? 404 : data === 'limit' ? 429 : 400 });
}
