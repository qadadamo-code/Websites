import { sbAnon } from '@/lib/supabase/server';
import { themeOf, blogDoc, esc, dateText, articleHtml, sitePaths, HTML_HEADERS } from '@/lib/blog';
export const revalidate = 60;

type Post = { slug: string; title: string; body: string; excerpt: string; image: string | null; published_at: string; updated_at: string; category: string | null };

/** One published article, with its own title, description and share tags. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; post: string }> }) {
  const { slug: raw, post: rawPost } = await params;
  const slug = raw.toLowerCase();
  let post = rawPost; try { post = decodeURIComponent(rawPost); } catch { /* keep as is */ }
  const sb = sbAnon();
  const [{ data: brain }, { data: rows }] = await Promise.all([sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_site_post', { p_slug: slug, p_post: post })]);
  const b = Array.isArray(brain) ? brain[0] : brain;
  const p = (Array.isArray(rows) ? rows[0] : rows) as Post | null;
  const { origin, home, blog } = sitePaths(req, slug);
  if (!b || !p) return new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>404</title><body style="font-family:system-ui;display:grid;place-items:center;min-height:90vh;text-align:center"><div><h1>المقال غير موجود</h1><p><a href="${esc(blog)}">المدونة</a></p></div>`, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  const th = themeOf(b);
  const ar = th.rtl;
  const url = `${origin}${blog}/${encodeURIComponent(p.slug)}`;
  const desc = p.excerpt.slice(0, 160);
  const body = `<article><div class="meta"><a href="${esc(blog)}">${ar ? 'المدونة' : 'Blog'}</a><span>·</span><time datetime="${esc(p.published_at)}">${esc(dateText(p.published_at, th.lang))}</time>${p.category ? `<span>·</span><a href="${esc(blog)}?c=${encodeURIComponent(p.category)}">${esc(p.category)}</a>` : ''}</div>
<h1>${esc(p.title)}</h1>${p.image ? `<img class="cover" src="${esc(p.image)}" alt="${esc(p.title)}">` : ''}
<div class="txt">${articleHtml(p.body)}</div>
<div class="cta"><b>${esc(th.name)}</b><a class="btn" href="${esc(home)}">${ar ? 'زر موقعنا' : 'Visit our site'}</a></div></article>`;
  const jsonLd = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: desc, datePublished: p.published_at, dateModified: p.updated_at, mainEntityOfPage: url, ...(p.image ? { image: [p.image] } : {}), publisher: { '@type': 'Organization', name: th.name, ...(th.logo ? { logo: { '@type': 'ImageObject', url: th.logo } } : {}) } };
  return new Response(blogDoc({ theme: th, title: `${p.title} | ${th.name}`, desc, canonical: url, image: p.image || undefined, home, blog, body, jsonLd, type: 'article' }), { headers: HTML_HEADERS });
}
