// The public blog of a published Najm site: /s/[slug]/blog and /s/[slug]/blog/[post].
// Pages are plain server-rendered HTML styled from the site's own colours, so they sit next to the site.

export const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export type Brain = { name?: string; memory?: Record<string, unknown> | null; html?: string | null } | null;
export type Theme = { name: string; primary: string; fontLink: string; font: string; logo: string; rtl: boolean; lang: string };

const HEX = /^#[0-9a-f]{6}$/i;
const GENERIC = /^(inherit|initial|sans-serif|serif|system-ui|ui-sans-serif|-apple-system|arial|helvetica|var\(.*)$/i;

function saturated(h: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) > 40;
}

/** Reads the site's brand colour, font and logo from its memory and its own HTML (no network). */
export function themeOf(b: Brain): Theme {
  const html = String(b?.html || '');
  const mem = (b?.memory || {}) as Record<string, unknown>;
  const str = (k: string) => (typeof mem[k] === 'string' ? String(mem[k]).trim() : '');
  const styles = (html.match(/<style[\s\S]*?<\/style>/gi) || []).join('\n').slice(0, 200_000);
  let primary = HEX.test(str('brand_color')) ? str('brand_color') : '';
  if (!primary) { const m = html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-f]{6})/i); if (m && saturated(m[1])) primary = m[1]; }
  if (!primary) { const m = styles.match(/--[\w-]*(?:primary|brand|accent|main)[\w-]*\s*:\s*(#[0-9a-f]{6})\b/i); if (m) primary = m[1]; }
  if (!primary) { for (const m of styles.matchAll(/#([0-9a-f]{6})\b/gi)) { if (saturated('#' + m[1])) { primary = '#' + m[1]; break; } } }
  if (!HEX.test(primary)) primary = '#5B2EFF';
  const fl = html.match(/<link[^>]+href=["'](https:\/\/fonts\.googleapis\.com\/css2?\?[^"']+)["']/i)?.[1] || '';
  let font = '';
  for (const m of styles.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) {
    const first = m[1].split(',')[0].trim().replace(/^["']|["']$/g, '');
    if (first && first.length < 40 && !GENERIC.test(first) && /^[\w\s-]+$/.test(first)) { font = first; break; }
  }
  const logo = [str('logo'), str('seo_icon')].find((u) => /^https:\/\//.test(u)) || '';
  const lang = html.match(/<html[^>]+lang=["']([a-z-]{2,8})["']/i)?.[1]?.toLowerCase() || 'ar';
  const rtl = /dir=["']rtl["']/i.test(html.slice(0, 600)) || lang.startsWith('ar') || !/<html[^>]+lang=/i.test(html);
  return { name: String(b?.name || ''), primary, fontLink: fl.replace(/&amp;/g, '&'), font, logo, rtl, lang };
}

/** Turns the article text from the content tools into safe HTML: short standalone lines become subheadings, dash lines become lists. */
export function articleHtml(body: string): string {
  const lines = String(body || '').replace(/\r/g, '').split('\n').map((l) => l.trim());
  const out: string[] = []; let list: string[] = []; let para: string[] = [];
  const flushList = () => { if (list.length) { out.push('<ul>' + list.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>'); list = []; } };
  const flushPara = () => { if (para.length) { out.push(`<p>${esc(para.join(' '))}</p>`); para = []; } };
  lines.forEach((l, i) => {
    if (!l) { flushList(); flushPara(); return; }
    const md = l.match(/^#{1,4}\s+(.+)$/);
    const bullet = l.match(/^[-*•]\s+(.+)$/) || l.match(/^\d+[.)]\s+(.+)$/);
    const next = lines.slice(i + 1).find((x) => x);
    const heading = md || (l.length <= 80 && !/[.!؟?،:]$/.test(l) && !bullet && !!next && next.length > l.length && i > 0);
    if (heading) { flushList(); flushPara(); out.push(`<h2>${esc((md ? md[1] : l).replace(/\*\*/g, ''))}</h2>`); return; }
    if (bullet) { flushPara(); list.push(bullet[1].replace(/\*\*/g, '')); return; }
    flushList(); para.push(l.replace(/\*\*/g, ''));
    flushPara();
  });
  flushList(); flushPara();
  return out.join('\n');
}

export function dateText(iso: string, lang: string) {
  try { return new Date(iso).toLocaleDateString(lang.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return ''; }
}

type Page = { theme: Theme; title: string; desc: string; canonical: string; image?: string; home: string; blog: string; body: string; jsonLd?: object; type?: 'website' | 'article' };

/** Full HTML document around a blog page. */
export function blogDoc(p: Page) {
  const th = p.theme;
  const fontFamily = `${th.font ? `'${th.font}',` : ''}'IBM Plex Sans Arabic','Inter Tight',system-ui,sans-serif`;
  const fonts = th.fontLink
    ? `<link rel="stylesheet" href="${esc(th.fontLink)}">`
    : `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap">`;
  const ui = th.rtl ? { back: 'العودة إلى الموقع', blog: 'المدونة' } : { back: 'Back to the site', blog: 'Blog' };
  return `<!DOCTYPE html><html lang="${esc(th.lang)}" dir="${th.rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title><meta name="description" content="${esc(p.desc)}"><link rel="canonical" href="${esc(p.canonical)}">
<meta property="og:type" content="${p.type || 'website'}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}"><meta property="og:url" content="${esc(p.canonical)}"><meta property="og:site_name" content="${esc(th.name)}">
${p.image ? `<meta property="og:image" content="${esc(p.image)}"><meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}
${th.logo ? `<link rel="icon" href="${esc(th.logo)}">` : ''}<meta name="theme-color" content="${th.primary}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>${fonts}
${p.jsonLd ? `<script type="application/ld+json">${JSON.stringify(p.jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
<style>
:root{--p:${th.primary};--ink:#17151f;--soft:#5d5a6b;--line:#ebe8f2;--bg:#fbfaff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:${fontFamily};-webkit-font-smoothing:antialiased}
a{color:var(--p)}.top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.top .in{max-width:1080px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:12px}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);text-decoration:none;font-weight:700;font-size:17px}
.brand img{height:34px;width:auto;max-width:120px;object-fit:contain;border-radius:8px}
.top .sp{flex:1}.top a.lnk{font-size:14px;text-decoration:none;color:var(--soft)}.top a.lnk:hover{color:var(--p)}
.btn{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:999px;background:var(--p);color:#fff;text-decoration:none;font-weight:600;font-size:14px}
main{max-width:1080px;margin:0 auto;padding:36px 20px 70px}
.hero{padding:26px 0 30px}.hero small{color:var(--p);font-weight:700;letter-spacing:.02em}.hero h1{font-size:clamp(30px,5vw,46px);line-height:1.25;margin:8px 0 10px}.hero p{color:var(--soft);font-size:17px;margin:0;max-width:640px;line-height:1.8}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:22px}
.card{background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden;text-decoration:none;color:inherit;display:flex;flex-direction:column;transition:transform .2s,box-shadow .2s}
.card:hover{transform:translateY(-3px);box-shadow:0 18px 40px -22px color-mix(in srgb,var(--p) 55%,transparent)}
.card .im{aspect-ratio:16/10;background:color-mix(in srgb,var(--p) 12%,#fff);overflow:hidden}.card .im img{width:100%;height:100%;object-fit:cover;display:block}
.card .bd{padding:18px 20px 22px;display:flex;flex-direction:column;gap:8px}.card h2{font-size:19px;line-height:1.5;margin:0}.card p{margin:0;color:var(--soft);font-size:15px;line-height:1.8}.card time{font-size:13px;color:var(--soft)}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 22px}.chips a{padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:#fff;color:var(--soft);text-decoration:none;font-size:14px}.chips a.on{background:var(--p);border-color:var(--p);color:#fff}
.sub{margin:44px auto 0;max-width:620px;padding:24px;border-radius:20px;background:#fff;border:1px solid var(--line);display:flex;flex-direction:column;gap:12px}.sub b{font-size:18px}.sub .row{display:flex;gap:8px}.sub input[type=email]{flex:1;min-width:0;padding:11px 14px;border-radius:12px;border:1px solid var(--line);font:inherit;font-size:16px}.sub .btn{border:0;cursor:pointer;font:inherit;font-weight:600}.sub .ok{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;color:var(--soft);line-height:1.7}.sub .ok input{margin-top:5px}.sub .msg{margin:0;font-size:14px;color:var(--p)}.sub .msg:empty{display:none}
.empty{padding:60px 20px;text-align:center;color:var(--soft);background:#fff;border:1px dashed var(--line);border-radius:20px}
article{max-width:720px;margin:0 auto}
article .meta{color:var(--soft);font-size:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
article h1{font-size:clamp(30px,5.2vw,44px);line-height:1.3;margin:12px 0 18px;letter-spacing:-.01em}
article .cover{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:22px;margin:8px 0 30px;background:color-mix(in srgb,var(--p) 12%,#fff)}
article .txt{font-size:19px;line-height:2}article .txt p{margin:0 0 1.15em}article .txt h2{font-size:25px;line-height:1.5;margin:1.8em 0 .6em;padding-inline-start:14px;border-inline-start:4px solid var(--p)}
article .txt ul{padding-inline-start:1.3em;margin:0 0 1.2em}article .txt li{margin:.35em 0}
.cta{margin:42px 0 0;padding:24px;border-radius:20px;background:color-mix(in srgb,var(--p) 9%,#fff);border:1px solid color-mix(in srgb,var(--p) 22%,#fff);display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.cta b{font-size:18px}
footer{border-top:1px solid var(--line);padding:26px 20px;text-align:center;color:var(--soft);font-size:14px}footer a{text-decoration:none}
@media(max-width:600px){article .txt{font-size:17.5px}.top .in{padding:10px 14px}}
</style></head><body>
<header class="top"><div class="in"><a class="brand" href="${esc(p.home)}">${th.logo ? `<img src="${esc(th.logo)}" alt="">` : ''}<span>${esc(th.name)}</span></a><span class="sp"></span><a class="lnk" href="${esc(p.blog)}">${ui.blog}</a><a class="btn" href="${esc(p.home)}">${ui.back}</a></div></header>
<main>${p.body}</main>
<footer><a href="${esc(p.home)}">${esc(th.name)}</a></footer>
</body></html>`;
}

/** Where the site lives for this request: the site's own domain (no prefix) or the shared sites origin (/s/slug). */
export function sitePaths(req: Request, slug: string) {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase();
  const own = req.headers.get('x-najm-domain') === '1';
  const base = own ? '' : `/s/${slug}`;
  const origin = host ? 'https://' + host.replace(/:\d+$/, '') : '';
  return { base, origin, home: base || '/', blog: `${base}/blog` };
}

export const HTML_HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=60, stale-while-revalidate=600' };
