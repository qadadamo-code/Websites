import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_KEY } from './lib/env';

const OWN = /(^|\.)theplanetco\.com$|\.vercel\.app$|^localhost$|^127\.0\.0\.1$/;
const APP = /^\/(dashboard|p|build|billing|admin|account|api)(\/|$)/;
const hosts = new Map<string, { slug: string | null; at: number }>();
/** A customer's own domain: which published site does it show? Cached for a minute. */
async function siteFor(host: string): Promise<string | null> {
  const hit = hosts.get(host);
  if (hit && Date.now() - hit.at < 60_000) return hit.slug;
  let slug: string | null = null;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/najm_site_by_host', { method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: 'Bearer ' + SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ p_host: host }), signal: AbortSignal.timeout(4000) });
    if (r.ok) { const j = await r.json(); slug = typeof j === 'string' && j ? j : null; } else return hit?.slug ?? null;
  } catch { return hit?.slug ?? null; }
  hosts.set(host, { slug, at: Date.now() });
  return slug;
}

export async function middleware(req: NextRequest) {
  const host = (req.headers.get('host') || '').toLowerCase().replace(/:\d+$/, '');
  const path = req.nextUrl.pathname;
  if (host && !OWN.test(host)) {
    // Customer domain: the home page is their site; site assets and APIs pass; every other Najm page goes back to their home.
    if (/^\/(api|s)\//.test(path) || /\.[a-z0-9]{2,5}$/i.test(path)) return NextResponse.next();
    const slug = await siteFor(host);
    if (!slug) return new NextResponse('Site not found', { status: 404 });
    if (path === '/') return NextResponse.rewrite(new URL('/s/' + slug, req.url));
    return NextResponse.redirect(new URL('/', req.url));
  }
  if (!APP.test(path)) return NextResponse.next();
  let res = NextResponse.next({ request: req });
  const s = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  await s.auth.getUser();
  return res;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
