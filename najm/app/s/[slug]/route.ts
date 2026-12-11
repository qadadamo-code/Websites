import { sbAnon } from '@/lib/supabase/server';
import { withSafeHead } from '@/lib/safeRuntime';
import { rewriteImages } from '@/lib/images';
import { sitePaths } from '@/lib/blog';
import { siteSeoHead } from '@/lib/siteSeo';
import { sitePixelsHead } from '@/lib/sitePixels';
export const revalidate = 30;
const BADGE = `<a href="/" target="_blank" style="position:fixed;bottom:14px;left:14px;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:99px;background:#1A0B3D;color:#F3EFFA;font:600 12px/1 'Inter Tight',system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.25)"><svg width="12" height="12" viewBox="-50 -50 100 100" fill="#FCBB00"><path d="M0-50C4-18 18-4 50 0 18 4 4 18 0 50-4 18-18 4-50 0-18-4-4-18 0-50Z"/></svg>Built with najm</a>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const sb = sbAnon();
  const [{ data }, { data: brain }, { data: payOn }, { data: acctOn }, { data: codOn }, { data: shop }] = await Promise.all([sb.rpc('najm_public_site', { p_slug: slug }), sb.rpc('najm_site_brain', { p_slug: slug }), sb.rpc('najm_pay_enabled', { p_slug: slug }), sb.rpc('najm_site_accounts_enabled', { p_slug: slug }), sb.rpc('najm_store_cod', { p_slug: slug }), sb.rpc('najm_store_public', { p_slug: slug })]);
  const row = Array.isArray(data) ? data[0] : data;
  const b = Array.isArray(brain) ? brain[0] : brain;
  if (!row?.html) {
    return new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>najm</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E0526;color:#F3EFFA;font-family:system-ui"><div style="text-align:center"><h1 style="font-size:28px">الموقع مش موجود</h1><p><a style="color:#FCBB00" href="/">ابنِ موقعك مع نجم</a></p></div></body></html>`, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  let html: string = withSafeHead(rewriteImages(row.html));
  const kind = b?.kind || 'website';
  const chat = b?.memory?.chat_enabled === false ? '0' : '1';
  const head = `<link rel="manifest" href="/s/${slug}/manifest.webmanifest"><link rel="apple-touch-icon" href="/s/${slug}/icon"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${esc(b?.name || 'najm')}">`;
  const script = `<script src="/najm-runtime.js?v=9" defer data-slug="${slug}" data-kind="${kind}" data-pay="${(shop ? shop.paymob === true : payOn === true) ? '1' : '0'}" data-cod="${codOn === true ? '1' : '0'}" data-stripe="${shop?.stripe === true ? '1' : '0'}" data-cur="${/^[A-Z]{3}$/.test(shop?.currency || '') ? shop.currency : 'EGP'}" data-remind="${shop?.remind === true ? '1' : '0'}" data-acct="${acctOn === true && kind !== 'system' ? '1' : '0'}" data-chat="${kind === 'system' ? '0' : chat}" data-name="${esc(b?.name || '')}"></script>`;
  // SEO settings the owner saved in the project hub (title, description, share image)
  const seo = (k: string) => { const v = b?.memory?.[k]; return typeof v === 'string' ? v.trim().slice(0, k === 'seo_title' ? 90 : 300) : ''; };
  const sTitle = seo('seo_title'); const sDesc = seo('seo_desc'); const sImg = /^https:\/\//.test(seo('seo_image')) ? seo('seo_image') : '';
  let seoHead = '';
  if (sTitle) { html = html.replace(/<title>[\s\S]*?<\/title>/i, ''); seoHead += `<title>${esc(sTitle)}</title><meta property="og:title" content="${esc(sTitle)}">`; }
  if (sDesc) { html = html.replace(/<meta[^>]+name=["']description["'][^>]*>/i, ''); seoHead += `<meta name="description" content="${esc(sDesc)}"><meta property="og:description" content="${esc(sDesc)}">`; }
  const sIcon = /^https:\/\//.test(seo('seo_icon')) ? seo('seo_icon') : '';
  if (sIcon) { html = html.replace(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]*>/gi, ''); seoHead += `<link rel="icon" href="${esc(sIcon)}">`; }
  if (sImg) seoHead += `<meta property="og:image" content="${esc(sImg)}"><meta name="twitter:card" content="summary_large_image">`;
  // canonical address, share tags, search-engine visibility and business details for search and AI answers
  const { origin, home } = sitePaths(req, slug);
  const extra = siteSeoHead(html, (b?.memory || {}) as Record<string, unknown>, { name: b?.name || '', url: origin ? origin + home : '', title: sTitle, desc: sDesc, image: sImg });
  html = extra.html; seoHead += extra.head;
  seoHead += sitePixelsHead((b?.memory || {}) as Record<string, unknown>); // analytics and ad tools the owner connected
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, head + seoHead + '</head>') : head + seoHead + html;
  html = html.replace(/<\/body>/i, script + (row.plan === 'free' ? BADGE : '') + '</body>');
  if (!/<\/body>/i.test(row.html)) html += script;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=30, stale-while-revalidate=300' } });
}
