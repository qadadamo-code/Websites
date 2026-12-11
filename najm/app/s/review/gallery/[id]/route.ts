import { sbAnon } from '@/lib/supabase/server';
import { withSafeHead } from '@/lib/safeRuntime';
import { rewriteImages } from '@/lib/images';
export const dynamic = 'force-dynamic';

const page = (title: string, status: number) => new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>najm</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E0526;color:#F3EFFA;font-family:system-ui"><h1 style="font-size:22px;padding:24px;text-align:center">${title}</h1></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });

// A small fixed label so nobody takes the preview for a real business. Built with DOM calls inside a closed shadow root.
const label = `<script>(function(){function go(){var h=document.createElement('najm-tpl');h.style.setProperty('all','initial','important');h.style.setProperty('display','block','important');document.body.appendChild(h);var r=h.attachShadow({mode:'closed'});var d=document.createElement('div');d.setAttribute('dir','rtl');d.style.cssText="position:fixed;bottom:12px;inset-inline:0;margin:auto;width:max-content;max-width:92%;z-index:2147483647;background:#1A0B3D;color:#F3EFFA;border-radius:99px;padding:9px 16px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3)";d.textContent='معاينة قالب من معرض نجم: البيانات فيه أمثلة وليست لنشاط حقيقي';r.appendChild(d)}if(document.body)go();else document.addEventListener('DOMContentLoaded',go)})();</script>`;

/** Preview of one live template from the community gallery (no forms reach anyone: the page has no site behind it). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^\d{1,12}$/.test(id)) return page('القالب غير موجود', 404);
  const { data, error } = await sbAnon().rpc('najm_gallery_html', { p_id: Number(id) });
  if (error || typeof data !== 'string' || !data) return page('القالب غير متاح', 404);
  let html = withSafeHead(rewriteImages(data));
  const head = '<meta name="robots" content="noindex, nofollow">';
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, head + '</head>') : head + html;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, label + '</body>') : html + label;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=300', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' } });
}
