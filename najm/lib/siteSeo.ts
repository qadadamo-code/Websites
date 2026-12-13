// Search and share tags for a published site, added at serve time from the owner's SEO settings (project memory).
// Nothing here overrides tags the page already has, except the robots tag when the owner hides the site from search.

import { parseAlternates } from './siteRoutes';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const str = (m: Record<string, unknown>, k: string, n = 300) => (typeof m[k] === 'string' ? (m[k] as string).trim().slice(0, n) : '');
const on = (v: unknown) => v === true || v === '1' || v === 'true';

export function siteSeoHead(html: string, m: Record<string, unknown>, o: { name: string; url: string; title: string; desc: string; image: string }) {
  let head = '';
  const has = (re: RegExp) => re.test(html);
  if (o.url && !has(/<link[^>]+rel=["']canonical["']/i)) head += `<link rel="canonical" href="${esc(o.url)}">`;
  if (o.url && !has(/property=["']og:url["']/i)) head += `<meta property="og:url" content="${esc(o.url)}">`;
  if (!has(/property=["']og:type["']/i)) head += `<meta property="og:type" content="website">`;
  if (o.name && !has(/property=["']og:site_name["']/i)) head += `<meta property="og:site_name" content="${esc(o.name.slice(0, 80))}">`;
  const lang = (html.match(/<html[^>]+\blang=["']([a-z]{2})/i) || [])[1]?.toLowerCase();
  if (lang && !has(/property=["']og:locale["']/i)) head += `<meta property="og:locale" content="${lang === 'ar' ? 'ar_EG' : lang === 'en' ? 'en_US' : lang}">`;
  // other-language versions the owner listed (hreflang), with this page and x-default when the page names its language
  const alts = parseAlternates(m.seo_alt);
  if (alts.length && o.url && !has(/hreflang=/i)) {
    if (lang && !alts.some((a) => a.lang.split('-')[0] === lang)) head += `<link rel="alternate" hreflang="${lang}" href="${esc(o.url)}">`;
    for (const a of alts) head += `<link rel="alternate" hreflang="${esc(a.lang)}" href="${esc(a.url)}">`;
    head += `<link rel="alternate" hreflang="x-default" href="${esc(o.url)}">`;
  }
  // the owner can hide a site from search engines (for example while testing it)
  if (on(m.seo_noindex)) { html = html.replace(/<meta[^>]+name=["']robots["'][^>]*>/gi, ''); head += `<meta name="robots" content="noindex,nofollow">`; }
  // business details as structured data, only when the page has none of its own
  if (!on(m.seo_no_schema) && !has(/application\/ld\+json/i)) {
    const phone = str(m, 'phone', 30) || str(m, 'whatsapp', 30);
    const address = str(m, 'address', 200);
    const ld: Record<string, unknown> = {
      '@context': 'https://schema.org', '@type': str(m, 'seo_type', 40).replace(/[^A-Za-z]/g, '') || 'LocalBusiness',
      name: (o.title || o.name).slice(0, 120), ...(o.desc ? { description: o.desc } : {}), ...(o.url ? { url: o.url } : {}), ...(o.image ? { image: o.image } : {}),
      ...(phone ? { telephone: phone } : {}), ...(address ? { address: { '@type': 'PostalAddress', streetAddress: address } } : {}),
      ...(str(m, 'hours', 200) ? { openingHours: str(m, 'hours', 200) } : {}),
    };
    if (ld.name) head += `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  }
  return { html, head };
}

/** robots.txt for a site on its own domain or subdomain. */
export function siteRobots(m: Record<string, unknown>, origin: string) {
  if (on(m.seo_noindex)) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\nDisallow: /account\nDisallow: /order/\n${origin ? `Sitemap: ${origin}/sitemap.xml\n` : ''}`;
}

/** llms.txt: a short plain-text summary for AI answer engines (name, description, contact, pages). No ranking is promised. */
export function siteLlms(name: string, m: Record<string, unknown>, origin: string, home: string, posts: { title: string; slug: string }[]) {
  const lines = [`# ${name}`, ''];
  const d = str(m, 'seo_desc', 400) || str(m, 'about', 400);
  if (d) lines.push(`> ${d.replace(/\n+/g, ' ')}`, '');
  const facts: [string, string][] = [['Phone', str(m, 'phone', 30) || str(m, 'whatsapp', 30)], ['Address', str(m, 'address', 200)], ['Hours', str(m, 'hours', 200)]];
  for (const [k, v] of facts) if (v) lines.push(`- ${k}: ${v.replace(/\n+/g, ' ')}`);
  lines.push('', '## Pages', `- [Home](${origin}${home})`);
  for (const p of posts.slice(0, 50)) lines.push(`- [${p.title.replace(/[\[\]\n]/g, ' ').slice(0, 120)}](${origin}${home === '/' ? '' : home}/blog/${encodeURIComponent(p.slug)})`);
  return lines.join('\n') + '\n';
}
