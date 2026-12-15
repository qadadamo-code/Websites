import { sbAnon } from '@/lib/supabase/server';
import { renderSite } from '@/lib/siteRender';
import { parseRedirects, findRedirect } from '@/lib/siteRoutes';

export const revalidate = 30;

const TYPES: Record<string, string> = {
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8',
  md: 'text/plain; charset=utf-8', xml: 'application/xml; charset=utf-8', svg: 'image/svg+xml; charset=utf-8',
};
/** The owner's 301 redirect for a path the site does not have, if any. */
async function redirectFor(req: Request, slug: string, p: string) {
  const { data } = await sbAnon().rpc('najm_site_brain', { p_slug: slug });
  const row = Array.isArray(data) ? data[0] : data;
  const to = row?.memory ? findRedirect(parseRedirects((row.memory as Record<string, unknown>).redirects), p, slug) : null;
  return to ? Response.redirect(new URL(to, req.url), 301) : null;
}

const PATH = /^[a-z0-9][a-z0-9_-]{0,60}(\/[a-z0-9][a-z0-9_-]{0,60}){0,3}\.(html|css|js|json|txt|svg|xml|md)$/;

/** The other files of a multi-file project: pages go through the same renderer as the home page, the rest is served as is. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; path: string[] }> }) {
  const { slug: rawSlug, path } = await params;
  const slug = rawSlug.toLowerCase();
  const p = path.join('/').toLowerCase();
  if (p === 'index.html') return Response.redirect(new URL(`/s/${slug}`, req.url), 308);
  if (!PATH.test(p)) return (await redirectFor(req, slug, p)) || new Response('Not found', { status: 404 });
  const ext = p.slice(p.lastIndexOf('.') + 1);
  if (ext === 'html') {
    const res = await renderSite(req, slug, p);
    return res.status === 404 ? (await redirectFor(req, slug, p)) || res : res;
  }
  const { data } = await sbAnon().rpc('najm_public_file', { p_slug: slug, p_path: p });
  if (!data) return (await redirectFor(req, slug, p)) || new Response('Not found', { status: 404 });
  const headers: Record<string, string> = { 'content-type': TYPES[ext] || 'text/plain; charset=utf-8', 'cache-control': 'public, s-maxage=30, stale-while-revalidate=300', 'x-content-type-options': 'nosniff' };
  // an SVG opened on its own must not run scripts
  if (ext === 'svg') headers['content-security-policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
  return new Response(String((data as { content: string }).content), { headers });
}
