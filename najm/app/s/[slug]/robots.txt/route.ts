import { sbAnon } from '@/lib/supabase/server';
import { sitePaths } from '@/lib/blog';
import { siteRobots } from '@/lib/siteSeo';
export const revalidate = 300;

/** robots.txt of a published site (served at /robots.txt on its own domain or subdomain). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const { data: brain } = await sbAnon().rpc('najm_site_brain', { p_slug: slug });
  const b = Array.isArray(brain) ? brain[0] : brain;
  if (!b) return new Response('Not found', { status: 404 });
  const { origin, base } = sitePaths(req, slug);
  return new Response(siteRobots(b.memory || {}, base ? '' : origin), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, s-maxage=300' } });
}
