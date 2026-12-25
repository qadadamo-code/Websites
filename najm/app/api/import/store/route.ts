import { sbServer } from '@/lib/supabase/server';
import { safeFetch, readCapped } from '@/lib/safeFetch';
import { allowStrict } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Reads the public product list of a Shopify or WooCommerce store (the same data their storefront shows to any visitor),
// so the owner can turn it into a products table in Najm. No keys: only what the store already publishes.
type Row = { name: string; price: string; compare_at: string; sku: string; stock: string; category: string; image: string; description: string; url: string };
const strip = (h: unknown) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 600);

async function json(url: string) {
  const r = await safeFetch(url, { timeout: 12000, headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP_' + r.status);
  return JSON.parse(await readCapped(r, 6_000_000));
}

async function shopify(base: URL): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; page <= 4 && out.length < 1000; page++) {
    const j = await json(`${base.origin}/products.json?limit=250&page=${page}`) as { products?: Record<string, unknown>[] };
    const list = j.products || [];
    for (const p of list) {
      const v = ((p.variants as Record<string, unknown>[]) || [])[0] || {};
      const img = ((p.images as { src?: string }[]) || [])[0]?.src || '';
      out.push({ name: strip(p.title), price: String(v.price ?? ''), compare_at: String(v.compare_at_price ?? ''), sku: String(v.sku ?? ''), stock: v.available === false ? '0' : '', category: strip(p.product_type), image: img, description: strip(p.body_html), url: `${base.origin}/products/${p.handle}` });
    }
    if (list.length < 250) break;
  }
  return out;
}

async function woo(base: URL): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; page <= 10 && out.length < 1000; page++) {
    const list = await json(`${base.origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`) as Record<string, unknown>[];
    if (!Array.isArray(list)) break;
    for (const p of list) {
      const pr = (p.prices || {}) as { price?: string; regular_price?: string; currency_minor_unit?: number };
      const unit = Math.pow(10, Number(pr.currency_minor_unit ?? 2));
      const money = (v?: string) => (v && /^\d+$/.test(v) ? String(Number(v) / unit) : '');
      out.push({ name: strip(p.name), price: money(pr.price), compare_at: pr.regular_price !== pr.price ? money(pr.regular_price) : '', sku: String(p.sku ?? ''), stock: p.is_in_stock === false ? '0' : '', category: ((p.categories as { name?: string }[]) || []).map((c) => strip(c.name)).join(', '), image: ((p.images as { src?: string }[]) || [])[0]?.src || '', description: strip(p.short_description || p.description), url: String(p.permalink || '') });
    }
    if (list.length < 100) break;
  }
  return out;
}

/** POST {url}: rows of the store's public products, as {platform, cols, rows}. */
export async function POST(req: Request) {
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (!(await allowStrict('storeimport:' + auth.user.id, 600, 10))) return Response.json({ error: 'RATE' }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { url?: string };
  let base: URL;
  try { base = new URL(/^https?:\/\//i.test(String(b.url || '')) ? String(b.url) : 'https://' + String(b.url || '')); } catch { return Response.json({ error: 'BAD_URL' }, { status: 400 }); }
  if (base.protocol !== 'https:' && base.protocol !== 'http:') return Response.json({ error: 'BAD_URL' }, { status: 400 });
  let platform = '', rows: Row[] = [];
  try { rows = await shopify(base); platform = 'shopify'; } catch { /* not Shopify */ }
  if (!rows.length) { try { rows = await woo(base); platform = 'woocommerce'; } catch { /* not WooCommerce */ } }
  if (!rows.length) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const cols = ['name', 'price', 'compare_at', 'sku', 'stock', 'category', 'image', 'description', 'url'] as const;
  return Response.json({ platform, cols, rows: rows.slice(0, 1000).map((r) => cols.map((c) => r[c])) });
}
