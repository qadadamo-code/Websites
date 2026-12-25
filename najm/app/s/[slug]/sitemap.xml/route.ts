import { sbAnon } from '@/lib/supabase/server';
import { esc, sitePaths } from '@/lib/blog';
export const revalidate = 300;

/** Sitemap of a published site: the home page, the blog and every published article. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const sb = sbAnon();
  const [{ data: brain }, { data: posts }, { data: paths }] = await Promise.all([sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_site_posts', { p_slug: slug }), sb.rpc('najm_public_paths', { p_slug: slug })]);
  const b = Array.isArray(brain) ? brain[0] : brain;
  if (!b) return new Response('Not found', { status: 404 });
  const { origin, home, blog } = sitePaths(req, slug);
  const list = (Array.isArray(posts) ? posts : []) as { slug: string; published_at: string }[];
  const urls = [`<url><loc>${esc(origin + home)}</loc></url>`];
  // the other pages of a multi-file project (null before schema v45)
  for (const f of (Array.isArray(paths) ? paths : []) as string[]) if (f.endsWith('.html')) urls.push(`<url><loc>${esc(`${origin}/s/${slug}/${f}`)}</loc></url>`);
  if (list.length) {
    urls.push(`<url><loc>${esc(origin + blog)}</loc><lastmod>${esc(list[0].published_at.slice(0, 10))}</lastmod></url>`);
    for (const p of list) urls.push(`<url><loc>${esc(`${origin}${blog}/${encodeURIComponent(p.slug)}`)}</loc><lastmod>${esc(p.published_at.slice(0, 10))}</lastmod></url>`);
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, s-maxage=300' } });
}
