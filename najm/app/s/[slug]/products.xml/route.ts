import { sbAnon } from '@/lib/supabase/server';
import { sitePaths } from '@/lib/blog';
import { readCatalog } from '@/lib/catalog';
import { buildFeed } from '@/lib/feed';
export const revalidate = 900;

/** Product feed of a published store, for Google Merchant Center and Meta Commerce Manager (Facebook and
 *  Instagram shops). It lists only what the store already shows publicly: names, prices, photos and stock. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const sb = sbAnon();
  const [{ data: brain }, { data: cat }, { data: shop }] = await Promise.all([
    sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_catalog_public', { p_slug: slug }), sb.rpc('najm_store_public', { p_slug: slug }),
  ]);
  const b = (Array.isArray(brain) ? brain[0] : brain) as { name?: string } | null;
  if (!b || !shop) return new Response('Not found', { status: 404 });
  const rows = readCatalog(cat);
  // stock per product, read the way the checkout reads it; without the server key the feed simply says in stock
  let stock: Record<string, number | null> = {};
  const secret = process.env.NAJM_CRON_SECRET;
  if (secret && rows.length) {
    const { data } = await sb.rpc('najm_store_site', { p_secret: secret, p_slug: slug, p_coupon: null, p_keys: rows.map((r) => r.key) });
    const s = (data as { stock?: Record<string, number> } | null)?.stock;
    if (s && typeof s === 'object') stock = s;
  }
  const { origin, home } = sitePaths(req, slug);
  const { xml } = buildFeed({ rows, currency: String((shop as { currency?: string }).currency || 'EGP'), store: b.name || slug, link: origin + home, stock });
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, s-maxage=900, stale-while-revalidate=3600' } });
}
