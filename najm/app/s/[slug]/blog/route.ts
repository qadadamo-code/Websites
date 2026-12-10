import { sbAnon } from '@/lib/supabase/server';
import { themeOf, blogDoc, esc, dateText, sitePaths, HTML_HEADERS } from '@/lib/blog';
export const revalidate = 60;

type Row = { slug: string; title: string; excerpt: string; image: string | null; published_at: string };

/** The site's blog: every article the owner published from the content tools. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const sb = sbAnon();
  const [{ data: brain }, { data: posts }] = await Promise.all([sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_site_posts', { p_slug: slug })]);
  const b = Array.isArray(brain) ? brain[0] : brain;
  if (!b) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const th = themeOf(b);
  const { origin, home, blog } = sitePaths(req, slug);
  const list = (Array.isArray(posts) ? posts : []) as Row[];
  const ar = th.rtl;
  const cards = list.map((p) => `<a class="card" href="${esc(`${blog}/${encodeURIComponent(p.slug)}`)}"><div class="im">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : ''}</div><div class="bd"><time datetime="${esc(p.published_at)}">${esc(dateText(p.published_at, th.lang))}</time><h2>${esc(p.title)}</h2><p>${esc(p.excerpt)}${p.excerpt.length >= 218 ? '…' : ''}</p></div></a>`).join('');
  const title = `${ar ? 'المدونة' : 'Blog'} | ${th.name}`;
  const desc = ar ? `مقالات ونصائح من ${th.name}.` : `Articles and tips from ${th.name}.`;
  const body = `<section class="hero"><small>${ar ? 'المدونة' : 'Blog'}</small><h1>${esc(th.name)}</h1><p>${esc(desc)}</p></section>
${list.length ? `<div class="grid">${cards}</div>` : `<div class="empty">${ar ? 'لا توجد مقالات منشورة بعد.' : 'No articles yet.'}</div>`}`;
  return new Response(blogDoc({ theme: th, title, desc, canonical: origin + blog, home, blog, body, image: list.find((p) => p.image)?.image || undefined }), { headers: HTML_HEADERS });
}
