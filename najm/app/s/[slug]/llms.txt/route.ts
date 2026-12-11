import { sbAnon } from '@/lib/supabase/server';
import { sitePaths } from '@/lib/blog';
import { siteLlms } from '@/lib/siteSeo';
export const revalidate = 300;

/** llms.txt of a published site: a plain summary that AI answer engines can read. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const sb = sbAnon();
  const [{ data: brain }, { data: posts }] = await Promise.all([sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_site_posts', { p_slug: slug })]);
  const b = Array.isArray(brain) ? brain[0] : brain;
  if (!b) return new Response('Not found', { status: 404 });
  const m = (b.memory || {}) as Record<string, unknown>;
  if (m.seo_noindex === true || m.seo_noindex === '1') return new Response('Not found', { status: 404 });
  const { origin, home } = sitePaths(req, slug);
  const list = (Array.isArray(posts) ? posts : []) as { title: string; slug: string }[];
  return new Response(siteLlms(String(b.name || slug), m, origin, home, list), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, s-maxage=300' } });
}
