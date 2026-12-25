import { sbAnon } from '@/lib/supabase/server';
import { withSafeHead } from '@/lib/safeRuntime';
import { rewriteImages } from '@/lib/images';
import { reviewBar } from '@/lib/reviewBar';
export const dynamic = 'force-dynamic';

const page = (title: string, text: string, status: number) => new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>najm</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E0526;color:#F3EFFA;font-family:system-ui"><div style="text-align:center;padding:24px"><h1 style="font-size:24px">${title}</h1><p style="opacity:.75">${text}</p></div></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  if (!/^[a-f0-9]{64}$/.test(token)) return page('الرابط غير صحيح', 'اطلب من صاحب الموقع رابطاً جديداً.', 404);
  const { data, error } = await sbAnon().rpc('najm_review_site', { p_token: token });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row?.html) return page('انتهت صلاحية رابط المراجعة', 'اطلب من صاحب الموقع رابطاً جديداً.', 404);
  let html: string = withSafeHead(rewriteImages(row.html));
  const head = '<meta name="robots" content="noindex, nofollow">';
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, head + '</head>') : head + html;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, reviewBar(token) + '</body>') : html + reviewBar(token);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' } });
}
