import { sbAnon } from '@/lib/supabase/server';
export const revalidate = 30;
const BADGE = `<a href="/" target="_blank" style="position:fixed;bottom:14px;left:14px;z-index:2147483647;display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:99px;background:#0B1B33;color:#EAF2F0;font:600 12px/1 'Inter Tight',system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.25)"><svg width="12" height="12" viewBox="-50 -50 100 100" fill="#92C5B4"><path d="M0-50C4-18 18-4 50 0 18 4 4 18 0 50-4 18-18 4-50 0-18-4-4-18 0-50Z"/></svg>Built with najm</a>`;
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { data } = await sbAnon().rpc('najm_public_site', { p_slug: slug.toLowerCase() });
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.html) {
    return new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>najm</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#060E1C;color:#EAF2F0;font-family:system-ui"><div style="text-align:center"><h1 style="font-size:28px">الموقع مش موجود</h1><p><a style="color:#92C5B4" href="/">ابنِ موقعك مع نجم</a></p></div></body></html>`, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  let html: string = row.html;
  if (row.plan === 'free') html = html.replace(/<\/body>/i, BADGE + '</body>');
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=30, stale-while-revalidate=300' } });
}
