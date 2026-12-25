import { sbAnon } from '@/lib/supabase/server';
import { allow, visitorKey } from '@/lib/rateLimit';
import { themeOf, blogDoc, esc, sitePaths } from '@/lib/blog';
import { SLUG_RE as SLUG } from '@/lib/siteAccount';

// Newsletter sign-up from the site's blog (POST, with explicit consent) and unsubscribe by link (?t=token).
// Unsubscribing takes one press on the page, so mail scanners that open links do not unsubscribe anyone.
export const dynamic = 'force-dynamic';
const SECRET = () => process.env.NAJM_CRON_SECRET || '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NOSTORE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

async function page(req: Request, slug: string, msg: string, form?: string) {
  const { data: brain } = await sbAnon().rpc('najm_site_brain', { p_slug: slug });
  const b = Array.isArray(brain) ? brain[0] : brain;
  const { origin, home, blog } = sitePaths(req, slug);
  if (!b) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...NOSTORE } });
  const th = themeOf(b);
  const body = `<section class="hero" style="text-align:center;max-width:560px;margin:0 auto"><h1 style="font-size:30px">${esc(th.name)}</h1><p style="margin:0 auto">${msg}</p>${form || ''}</section>`;
  return new Response(blogDoc({ theme: th, title: th.name, desc: th.name, canonical: origin + blog + '/subscribe', home, blog, body }), { headers: { 'content-type': 'text/html; charset=utf-8', ...NOSTORE } });
}

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  if (!SLUG.test(slug)) return new Response('Not found', { status: 404 });
  const tok = new URL(req.url).searchParams.get('t') || '';
  const { blog } = sitePaths(req, slug);
  if (!UUID.test(tok)) return Response.redirect(new URL(blog, req.url), 302);
  const form = `<form method="post" action="${esc(blog)}/subscribe" style="margin-top:22px"><input type="hidden" name="t" value="${esc(tok)}"><input type="hidden" name="a" value="unsub"><button class="btn" style="border:0;cursor:pointer;font:inherit;font-weight:600">إلغاء الاشتراك · Unsubscribe</button></form>`;
  return page(req, slug, 'اضغط الزر لإيقاف رسائلنا إلى بريدك. لن نرسل لك بعدها.<br><span dir="ltr">Press the button to stop our emails to you.</span>', form);
}

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  if (!SLUG.test(slug)) return Response.json({ error: 'bad' }, { status: 400, headers: NOSTORE });
  if (!(await allow('sub:' + visitorKey(req), 3600, 12))) return Response.json({ error: 'rate' }, { status: 429, headers: NOSTORE });
  const ct = req.headers.get('content-type') || '';
  let f: Record<string, string> = {};
  try {
    if (ct.includes('application/json')) f = (await req.json()) as Record<string, string>;
    else { const fd = await req.formData(); fd.forEach((v, k) => { if (typeof v === 'string') f[k] = v; }); }
  } catch { return Response.json({ error: 'bad' }, { status: 400, headers: NOSTORE }); }
  const rpc = sbAnon();
  if (f.a === 'unsub') {
    if (!UUID.test(f.t || '')) return page(req, slug, 'الرابط غير صالح. · This link is not valid.');
    const { data, error } = await rpc.rpc('najm_site_unsubscribe', { p_secret: SECRET(), p_token: f.t });
    if (error) return page(req, slug, 'تعذّر إلغاء الاشتراك الآن. حاول بعد قليل. · Could not unsubscribe right now.');
    return page(req, slug, data ? 'تم إلغاء اشتراكك، ولن تصلك رسائلنا بعد الآن. · You are unsubscribed.' : 'الرابط غير صالح أو قديم. · This link is not valid.');
  }
  const email = String(f.email || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return Response.json({ error: 'email' }, { status: 400, headers: NOSTORE });
  if (f.consent !== 'yes') return Response.json({ error: 'consent' }, { status: 400, headers: NOSTORE });
  const consent = String(f.consent_text || '').slice(0, 400) || 'agreed to receive emails from the site';
  const { data, error } = await rpc.rpc('najm_site_subscribe', { p_secret: SECRET(), p_slug: slug, p_email: email, p_consent: consent, p_source: 'blog' });
  if (error || data !== 'ok') return Response.json({ error: data === 'LIMIT' ? 'limit' : 'failed' }, { status: 400, headers: NOSTORE });
  return Response.json({ ok: true }, { headers: NOSTORE });
}
